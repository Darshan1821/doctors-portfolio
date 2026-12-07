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

async function req(
  method: 'GET' | 'POST',
  path: string,
  body?: unknown,
  claims: Record<string, unknown> = {},
) {
  return new Request(`https://api.test${path}`, {
    method,
    headers: {
      authorization: `Bearer ${await idToken('u1', claims)}`,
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

const ownCert = () => doc('files/f1', { purpose: str('certificate'), ownerUid: str('u1') });

const valid = {
  firstName: 'Asha',
  lastName: 'Mehta',
  phone: '+91 98765 43210',
  designation: 'Ayurveda physician',
  qualifications: ['BAMS', 'MD (Ayu)', 'BAMS'],
  specializations: 'Panchakarma, Skin',
  experienceYears: 8,
  registrationNumber: 'GUJ-12345',
  council: 'Gujarat Board of Ayurvedic and Unani Systems of Medicine',
  certificateFileId: 'f1',
};

describe('POST /doctor/application', () => {
  it('needs a signed-in caller', async () => {
    stubFetch([]);
    const res = await run(
      new Request('https://api.test/doctor/application', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'https://example.web.app' },
        body: JSON.stringify(valid),
      }),
    );
    expect(res.status).toBe(401);
  });

  it('refuses callers who are already doctors', async () => {
    const calls = stubFetch([]);
    const res = await run(await req('POST', '/doctor/application', valid, { doctor: true }));
    expect(res.status).toBe(409);
    expect(calls).toHaveLength(0);
  });

  it('validates every field and lists the errors', async () => {
    const calls = stubFetch([]);
    const res = await run(
      await req('POST', '/doctor/application', { ...valid, firstName: '', council: '' }),
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { details: Record<string, string> } };
    expect(Object.keys(body.error.details).sort()).toEqual(['council', 'firstName']);
    expect(calls).toHaveLength(0);
  });

  it('rejects bad experience and empty qualifications', async () => {
    stubFetch([]);
    const res = await run(
      await req('POST', '/doctor/application', {
        ...valid,
        experienceYears: 2.5,
        qualifications: [],
      }),
    );
    const body = (await res.json()) as { error: { details: Record<string, string> } };
    expect(Object.keys(body.error.details).sort()).toEqual(['experienceYears', 'qualifications']);
  });

  it("refuses a certificate that is someone else's", async () => {
    const calls = stubFetch([
      [
        '/documents/files/f1',
        () => doc('files/f1', { purpose: str('certificate'), ownerUid: str('x') }),
      ],
    ]);
    const res = await run(await req('POST', '/doctor/application', valid));
    expect(res.status).toBe(400);
    expect(writes(calls)).toHaveLength(0);
  });

  it('writes a pending application and emails the clinic', async () => {
    const calls = stubFetch([
      ['/documents/files/f1', ownCert],
      ['/documents/doctorApplications/u1', missing],
      [':commit', () => ok({})],
    ]);
    const res = await run(await req('POST', '/doctor/application', valid));
    expect(res.status).toBe(200);
    const w = named(writes(calls), 'doctorApplications/u1')[0]['update'] as {
      fields: Record<string, { stringValue?: string; arrayValue?: { values: unknown[] } }>;
    };
    expect(w.fields['status']).toEqual(str('pending'));
    expect(w.fields['email']).toEqual(str('u1@example.com'));
    // De-duplicated list; comma-separated string accepted.
    expect(w.fields['qualifications'].arrayValue!.values).toHaveLength(2);
    expect(w.fields['specializations'].arrayValue!.values).toHaveLength(2);
  });

  it('lets a rejected applicant resubmit and clears the old review', async () => {
    const calls = stubFetch([
      ['/documents/files/f1', ownCert],
      [
        '/documents/doctorApplications/u1',
        () => doc('doctorApplications/u1', { status: str('rejected') }),
      ],
      [':commit', () => ok({})],
    ]);
    const res = await run(await req('POST', '/doctor/application', valid));
    expect(res.status).toBe(200);
    const w = named(writes(calls), 'doctorApplications/u1')[0]['update'] as {
      fields: Record<string, unknown>;
    };
    expect(w.fields['reviewNote']).toEqual({ nullValue: null });
    expect(w.fields['resubmitted']).toEqual({ booleanValue: true });
  });

  it('refuses once approved', async () => {
    stubFetch([
      ['/documents/files/f1', ownCert],
      [
        '/documents/doctorApplications/u1',
        () => doc('doctorApplications/u1', { status: str('approved') }),
      ],
    ]);
    const res = await run(await req('POST', '/doctor/application', valid));
    expect(res.status).toBe(409);
  });
});
