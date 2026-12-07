import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { setKeySetForTests } from '../src/auth';
import type { Env } from '../src/env';
import worker from '../src/index';
import { makeCtx, makeEnv, ok, stubFetch, type Call } from './fakes';

let key: CryptoKey;
beforeAll(async () => {
  const pair = await generateKeyPair('RS256');
  key = pair.privateKey;
  setKeySetForTests(
    createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'k', alg: 'RS256' }] }),
  );
});
afterAll(() => setKeySetForTests(null));
afterEach(() => vi.unstubAllGlobals());

const env = () => makeEnv({ AUTH_EMULATOR_HOST: 'auth.test' });
const run = async (req: Request, e: Env = env()) => {
  const { ctx, settle } = makeCtx();
  const res = await worker.fetch(req as Parameters<typeof worker.fetch>[0], e, ctx);
  await settle();
  return res;
};
const idToken = (uid: string, claims: Record<string, unknown> = {}) =>
  new SignJWT({ email: `${uid}@example.com`, ...claims })
    .setProtectedHeader({ alg: 'RS256', kid: 'k' })
    .setSubject(uid)
    .setAudience('demo-project')
    .setIssuer('https://securetoken.google.com/demo-project')
    .setExpirationTime('1h')
    .sign(key);

async function req(method: 'GET' | 'POST', path: string, body?: unknown, claims = { admin: true }) {
  return new Request(`https://api.test${path}`, {
    method,
    headers: {
      authorization: `Bearer ${await idToken('boss', claims)}`,
      ...(body ? { 'content-type': 'application/json' } : {}),
      origin: 'https://example.web.app',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

const str = (v: string) => ({ stringValue: v });
const doc = (path: string, fields: Record<string, unknown>) =>
  ok({ name: `projects/p/databases/(default)/documents/${path}`, fields });
const missing = () => ok({ error: { status: 'NOT_FOUND' } }, 404);

/** Writes of every `:commit` call, flattened. */
const writes = (calls: Call[]) =>
  calls
    .filter((c) => c.url.endsWith(':commit'))
    .flatMap((c) => (c.body as { writes: Record<string, unknown>[] }).writes);
const named = (all: Record<string, unknown>[], part: string) =>
  all.filter((w) => String((w['update'] as { name?: string })?.name ?? '').includes(part));
const claimsSent = (calls: Call[]) =>
  calls
    .filter((c) => c.url.includes('accounts:update'))
    .map((c) => {
      const b = c.body as { customAttributes: string; validSince?: string };
      return { claims: JSON.parse(b.customAttributes), revoked: !!b.validSince };
    });

function identity(existing: Record<string, unknown> = {}) {
  return [
    [
      'accounts:lookup',
      () =>
        ok({
          users: [
            {
              localId: 'u1',
              email: 'asha@example.com',
              customAttributes: JSON.stringify(existing),
            },
          ],
        }),
    ],
    ['accounts:update', () => ok({ localId: 'u1' })],
  ] as [string, () => Response][];
}

const pendingApp = (status = 'pending') =>
  doc('doctorApplications/u1', {
    firstName: str('Asha'),
    lastName: str('Mehta'),
    email: str('asha@example.com'),
    designation: str('BAMS, MD (Ayu)'),
    status: str(status),
  });

describe('POST /admin/doctors/:uid/approve', () => {
  it('is admin-only', async () => {
    const calls = stubFetch([]);
    const res = await run(await req('POST', '/admin/doctors/u1/approve', {}, { admin: false }));
    expect(res.status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it('approves: application, unpublished profile and audit in one commit, then the claim', async () => {
    const calls = stubFetch([
      ['/documents/doctorApplications/u1', () => pendingApp()],
      ['/documents/doctors/u1', missing],
      [':runQuery', () => ok([])],
      [':commit', () => ok({})],
      ...identity({ admin: true }),
    ]);
    const res = await run(await req('POST', '/admin/doctors/u1/approve', {}));
    expect(res.status).toBe(200);

    const commit = calls.find(
      (c) => c.url.endsWith(':commit') && JSON.stringify(c.body).includes('doctorApplications'),
    )!;
    const ws = (commit.body as { writes: Record<string, unknown>[] }).writes;
    const profile = named(ws, 'documents/doctors/u1')[0]['update'] as {
      fields: Record<string, unknown>;
    };
    expect(profile.fields['published']).toEqual({ booleanValue: false });
    expect(profile.fields['slug']).toEqual(str('asha-mehta'));
    expect(profile.fields['uid']).toEqual(str('u1'));
    expect(named(ws, 'documents/auditLog/')).toHaveLength(1);
    expect(named(ws, 'doctorApplications/u1')[0]['updateMask']).toBeTruthy();

    // Existing claims are kept; doctor is added.
    expect(claimsSent(calls)).toEqual([{ claims: { admin: true, doctor: true }, revoked: false }]);
    // The applicant gets an in-app notice.
    expect(named(writes(calls), 'notifications/u1/items/')).toHaveLength(1);
  });

  it('is idempotent once approved: only re-applies the claim', async () => {
    const calls = stubFetch([
      ['/documents/doctorApplications/u1', () => pendingApp('approved')],
      [':commit', () => ok({})],
      [':runQuery', () => ok([])],
      ...identity(),
    ]);
    const res = await run(await req('POST', '/admin/doctors/u1/approve', {}));
    expect(res.status).toBe(200);
    expect(named(writes(calls), 'doctorApplications')).toHaveLength(0);
    expect(claimsSent(calls)).toEqual([{ claims: { doctor: true }, revoked: false }]);
  });

  it('explains a missing IAM role instead of failing silently', async () => {
    stubFetch([
      ['/documents/doctorApplications/u1', () => pendingApp('approved')],
      ['accounts:lookup', () => ok({ error: { message: 'PERMISSION_DENIED' } }, 403)],
    ]);
    const res = await run(await req('POST', '/admin/doctors/u1/approve', {}));
    expect(res.status).toBe(502);
    expect(((await res.json()) as { error: { message: string } }).error.message).toMatch(
      /Firebase Authentication Admin/,
    );
  });
});

describe('POST /admin/doctors/:uid/reject', () => {
  it('needs a reason', async () => {
    stubFetch([]);
    const res = await run(await req('POST', '/admin/doctors/u1/reject', { reason: '' }));
    expect(res.status).toBe(400);
  });

  it('rejects a pending application with an audit entry and no claim change', async () => {
    const calls = stubFetch([
      ['/documents/doctorApplications/u1', () => pendingApp()],
      [':commit', () => ok({})],
      [':runQuery', () => ok([])],
    ]);
    const res = await run(
      await req('POST', '/admin/doctors/u1/reject', { reason: 'Registration number not found.' }),
    );
    expect(res.status).toBe(200);
    const app = named(writes(calls), 'doctorApplications/u1')[0]['update'] as {
      fields: Record<string, unknown>;
    };
    expect(app.fields['status']).toEqual(str('rejected'));
    expect(app.fields['reviewNote']).toEqual(str('Registration number not found.'));
    expect(calls.some((c) => c.url.includes('accounts:'))).toBe(false);
  });

  it('will not reject an approved doctor (suspend instead)', async () => {
    stubFetch([['/documents/doctorApplications/u1', () => pendingApp('approved')]]);
    const res = await run(
      await req('POST', '/admin/doctors/u1/reject', { reason: 'Changed mind.' }),
    );
    expect(res.status).toBe(409);
  });
});

describe('POST /admin/doctors/:id/suspend', () => {
  it('suspends a legacy profile through its linked uid and signs the doctor out', async () => {
    const calls = stubFetch([
      [
        '/documents/doctors/legacy1',
        () => doc('doctors/legacy1', { uid: str('u1'), firstName: str('Shreya') }),
      ],
      [':commit', () => ok({})],
      ...identity({ doctor: true }),
    ]);
    const res = await run(
      await req('POST', '/admin/doctors/legacy1/suspend', { suspended: true, reason: 'On leave.' }),
    );
    expect(res.status).toBe(200);
    const upd = named(writes(calls), 'documents/doctors/legacy1')[0]['update'] as {
      fields: Record<string, unknown>;
    };
    expect(upd.fields['status']).toEqual({ booleanValue: false });
    expect(claimsSent(calls)).toEqual([{ claims: {}, revoked: true }]);
  });

  it('requires a reason to suspend', async () => {
    stubFetch([]);
    const res = await run(await req('POST', '/admin/doctors/legacy1/suspend', { suspended: true }));
    expect(res.status).toBe(400);
  });
});

describe('admin users', () => {
  it('lists users with roles only', async () => {
    stubFetch([
      [
        'accounts:batchGet',
        () =>
          ok({
            users: [
              {
                localId: 'a',
                email: 'a@x.com',
                customAttributes: '{"admin":true}',
                passwordHash: 'x',
              },
              { localId: 'b', email: 'b@x.com' },
            ],
            nextPageToken: 'n2',
          }),
      ],
    ]);
    const res = await run(await req('GET', '/admin/users'));
    const body = (await res.json()) as { users: Record<string, unknown>[]; nextPageToken: string };
    expect(body.nextPageToken).toBe('n2');
    expect(body.users[0]).toMatchObject({ uid: 'a', admin: true, doctor: false });
    expect(body.users[0]['passwordHash']).toBeUndefined();
  });

  it('cannot revoke your own admin access', async () => {
    stubFetch([]);
    const res = await run(await req('POST', '/admin/users/boss/admin', { grant: false }));
    expect(res.status).toBe(409);
  });

  it('grants admin with an audit entry', async () => {
    const calls = stubFetch([[':commit', () => ok({})], ...identity()]);
    const res = await run(await req('POST', '/admin/users/u1/admin', { grant: true }));
    expect(res.status).toBe(200);
    const audit = named(writes(calls), 'auditLog/')[0]['update'] as {
      fields: Record<string, unknown>;
    };
    expect(audit.fields['action']).toEqual(str('admin.grant'));
    expect(audit.fields['actorUid']).toEqual(str('boss'));
    expect(claimsSent(calls)).toEqual([{ claims: { admin: true }, revoked: false }]);
  });
});
