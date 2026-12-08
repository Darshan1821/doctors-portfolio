import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { setKeySetForTests } from '../src/auth';
import { setFileStoreForTests } from '../src/storage/file-store';
import type { Env } from '../src/env';
import worker from '../src/index';
import { FakeStore, makeCtx, makeEnv, ok, stubFetch } from './fakes';

let key: CryptoKey;
beforeAll(async () => {
  const pair = await generateKeyPair('RS256');
  key = pair.privateKey;
  setKeySetForTests(
    createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'k', alg: 'RS256' }] }),
  );
});
afterAll(() => {
  setKeySetForTests(null);
  setFileStoreForTests(null);
});
let store: FakeStore;
beforeEach(() => {
  store = new FakeStore();
  setFileStoreForTests(store);
});
afterEach(() => vi.unstubAllGlobals());

const run = (req: Request, env: Env) =>
  worker.fetch(req as Parameters<typeof worker.fetch>[0], env, makeCtx().ctx);
const idToken = (uid: string, claims: Record<string, unknown> = {}) =>
  new SignJWT(claims)
    .setProtectedHeader({ alg: 'RS256', kid: 'k' })
    .setSubject(uid)
    .setAudience('demo-project')
    .setIssuer('https://securetoken.google.com/demo-project')
    .setExpirationTime('1h')
    .sign(key);

const PDF = new TextEncoder().encode('%PDF-1.7\n...');
const FILE_ID = '11111111-2222-4333-8444-555555555555';
const doc = (path: string, fields: Record<string, unknown>) =>
  ok({ name: `projects/p/databases/(default)/documents/${path}`, fields });
const str = (v: string) => ({ stringValue: v });

/** patient p1 belongs to account `pat`; doctor `doc` is care-linked to p1; `other` is neither. */
function firestore(meta?: Record<string, unknown>) {
  return stubFetch([
    ['/documents/patients/p1', () => doc('patients/p1', { accountUid: str('pat') })],
    ['/documents/careLinks/doc_p1', () => doc('careLinks/doc_p1', {})],
    ['/documents/careLinks/', () => ok({ error: { status: 'NOT_FOUND' } }, 404)],
    [
      '/documents/appointments/a9',
      () => doc('appointments/a9', { patientId: str('p2'), doctorUid: str('doc') }),
    ],
    [
      `/documents/files/${FILE_ID}`,
      () => (meta ? doc(`files/${FILE_ID}`, meta) : ok({ error: { status: 'NOT_FOUND' } }, 404)),
    ],
    [':commit', () => ok({})],
  ]);
}

function upload(token: string, body: Uint8Array, type: string, query: string) {
  return new Request(`https://api.test/files?${query}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': type,
      'x-file-name': encodeURIComponent('lab report.pdf'),
    },
    body,
  });
}

describe('POST /files', () => {
  it('stores a report for a care-linked doctor and writes metadata', async () => {
    const calls = firestore();
    const env = makeEnv();
    const res = await run(
      upload(
        await idToken('doc', { doctor: true }),
        PDF,
        'application/pdf',
        'purpose=report&patientId=p1',
      ),
      env,
    );
    expect(res.status).toBe(201);
    expect(store.objects.size).toBe(1);
    const commit = calls.find((c) => c.url.endsWith(':commit'))!;
    const paths = (
      commit.body as { writes: { update: { name: string; fields: Record<string, unknown> } }[] }
    ).writes.map((w) => w.update.name.split('/documents/')[1]);
    const { id } = (await res.json()) as { id: string };
    expect(paths).toEqual([`files/${id}`, `reports/${id}`]);
    const fields = (commit.body as { writes: { update: { fields: Record<string, unknown> } }[] })
      .writes[1].update.fields;
    expect(fields['uploadedBy']).toEqual(str('doctor'));
    expect(fields['patientAccountUid']).toEqual(str('pat'));
  });

  it('refuses a report linked to an appointment of another patient', async () => {
    firestore();
    const env = makeEnv();
    const res = await run(
      upload(
        await idToken('doc', { doctor: true }),
        PDF,
        'application/pdf',
        'purpose=report&patientId=p1&appointmentId=a9',
      ),
      env,
    );
    expect(res.status).toBe(400);
    expect(store.objects.size).toBe(0);
  });

  it('refuses a doctor without a care link, and mismatched content', async () => {
    firestore();
    const env = makeEnv();
    const denied = await run(
      upload(
        await idToken('other', { doctor: true }),
        PDF,
        'application/pdf',
        'purpose=report&patientId=p1',
      ),
      env,
    );
    expect(denied.status).toBe(403);
    const fake = await run(
      upload(
        await idToken('pat'),
        new TextEncoder().encode('<html>'),
        'application/pdf',
        'purpose=report&patientId=p1',
      ),
      env,
    );
    expect(fake.status).toBe(415);
    expect(store.objects.size).toBe(0);
  });
});

describe('GET /files/:id', () => {
  const reportMeta = {
    storageRef: str('ref-report'),
    purpose: str('report'),
    ownerUid: str('doc'),
    patientId: str('p1'),
    name: str('lab.pdf'),
    type: str('application/pdf'),
    size: { integerValue: String(PDF.byteLength) },
  };
  const get = async (uid: string, claims: Record<string, unknown> = {}) =>
    new Request(`https://api.test/files/${FILE_ID}`, {
      headers: { authorization: `Bearer ${await idToken(uid, claims)}` },
    });

  it('streams to the patient with no-store', async () => {
    firestore(reportMeta);
    const env = makeEnv();
    store.objects.set('ref-report', PDF);
    const res = await run(await get('pat'), env);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(PDF);
  });

  it('hides reports from admins and strangers (404, not 403)', async () => {
    firestore(reportMeta);
    const env = makeEnv();
    store.objects.set('ref-report', PDF);
    expect((await run(await get('adm', { admin: true }), env)).status).toBe(404);
    expect((await run(await get('other'), env)).status).toBe(404);
  });

  it('lets admins read doctor certificates', async () => {
    firestore({
      ...reportMeta,
      purpose: str('certificate'),
      patientId: { nullValue: null },
      storageRef: str('ref-cert'),
    });
    const env = makeEnv();
    store.objects.set('ref-cert', PDF);
    expect((await run(await get('adm', { admin: true }), env)).status).toBe(200);
  });
});
