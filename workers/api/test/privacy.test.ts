import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { setKeySetForTests } from '../src/auth';
import { encodeFields } from '../src/firestore/values';
import worker from '../src/index';
import { FakeFirestore } from './fake-firestore';
import { makeCtx, makeEnv, stubFetch } from './fakes';

let key: CryptoKey;
beforeAll(async () => {
  const pair = await generateKeyPair('RS256');
  key = pair.privateKey;
  setKeySetForTests(
    createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'k', alg: 'RS256' }] }),
  );
});
afterAll(() => setKeySetForTests(null));

let fs: FakeFirestore;
const env = makeEnv();
const seed = (path: string, data: Record<string, unknown>) => fs.seed(path, encodeFields(data));
const doc = (path: string) => fs.data(path) as Record<string, any> | undefined;

beforeEach(() => {
  fs = new FakeFirestore();
  stubFetch([['firestore.test', fs.handle]]);
  seed('patients/walk1', {
    name: 'Ramesh Shah',
    email: 'ramesh@example.com',
    accountUid: null,
    ownerUid: null,
    createdByDoctorUid: 'doc1',
  });
  seed('appointments/w1', {
    patientId: 'walk1',
    patientAccountUid: null,
    doctorName: 'Dr. Shreya Patel',
    date: '2026-11-02',
  });
  seed('prescriptions/wr1', { patientId: 'walk1', patientAccountUid: null, status: 'final' });
  seed('reports/wrep', { patientId: 'walk1', patientAccountUid: null });
});
afterEach(() => vi.unstubAllGlobals());

const token = (uid: string, claims: Record<string, unknown> = {}) =>
  new SignJWT(claims)
    .setProtectedHeader({ alg: 'RS256', kid: 'k' })
    .setSubject(uid)
    .setAudience('demo-project')
    .setIssuer('https://securetoken.google.com/demo-project')
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(key);

async function call(path: string, body: unknown, uid?: string, claims = {}, method = 'POST') {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (uid) headers['authorization'] = `Bearer ${await token(uid, claims)}`;
  const req = new Request(`https://api.test${path}`, {
    method,
    headers,
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  });
  const { ctx, settle } = makeCtx();
  const res = await worker.fetch(req as Parameters<typeof worker.fetch>[0], env, ctx);
  await settle();
  return { status: res.status, body: (await res.json()) as Record<string, any> };
}

const ramesh = { email: 'ramesh@example.com', email_verified: true };

describe('claiming walk-in records', () => {
  it('lists and links records made with a verified email', async () => {
    const list = await call('/privacy/claims', null, 'u-ramesh', ramesh, 'GET');
    expect(list.body['claims']).toEqual([
      {
        patientId: 'walk1',
        name: 'Ramesh Shah',
        doctors: ['Dr. Shreya Patel'],
        visits: 1,
        lastVisit: '2026-11-02',
      },
    ]);
    const res = await call('/privacy/claims/walk1', {}, 'u-ramesh', ramesh);
    expect(res.status).toBe(200);
    expect(res.body['linked']).toBe(3);
    expect(doc('patients/walk1')).toMatchObject({ accountUid: 'u-ramesh', ownerUid: 'u-ramesh' });
    expect(doc('appointments/w1')!['patientAccountUid']).toBe('u-ramesh');
    expect(doc('prescriptions/wr1')!['patientAccountUid']).toBe('u-ramesh');
    expect(doc('reports/wrep')!['patientAccountUid']).toBe('u-ramesh');
    // Claimed once: nobody else can take it.
    expect((await call('/privacy/claims/walk1', {}, 'u-other', ramesh)).status).toBe(403);
  });

  it('never matches an unverified email or someone else', async () => {
    const unverified = { email: 'ramesh@example.com', email_verified: false };
    expect((await call('/privacy/claims', null, 'u-x', unverified, 'GET')).body['claims']).toEqual(
      [],
    );
    expect((await call('/privacy/claims/walk1', {}, 'u-x', unverified)).status).toBe(403);
    expect(
      (
        await call('/privacy/claims/walk1', {}, 'u-y', {
          email: 'y@example.com',
          email_verified: true,
        })
      ).status,
    ).toBe(403);
    expect(doc('patients/walk1')!['accountUid']).toBeNull();
  });
});

describe('deactivation request', () => {
  it('records the request for the admin', async () => {
    const res = await call('/privacy/deactivate', { reason: 'Moving abroad' }, 'u-ramesh', ramesh);
    expect(res.status).toBe(200);
    expect(doc('privacyRequests/u-ramesh')).toMatchObject({
      type: 'deactivate',
      status: 'open',
      reason: 'Moving abroad',
      email: 'ramesh@example.com',
    });
  });
});
