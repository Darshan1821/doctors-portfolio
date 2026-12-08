import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { setKeySetForTests } from '../src/auth';
import { encodeFields } from '../src/firestore/values';
import worker from '../src/index';
import { emptyContent } from '../../../src/app/data/clinical/rx';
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
const rx = (id: string) => fs.data(`prescriptions/${id}`) as Record<string, any>;

const content = {
  ...emptyContent(),
  diagnosis: { roga: '  Amlapitta  ' },
  medicines: [{ name: 'Avipattikar Churna', dose: '3 g', time: 'before-food' }, { name: '' }],
};
const draft = (extra: Record<string, unknown> = {}) => ({
  status: 'draft',
  doctorUid: 'doc1',
  doctorId: 'd1',
  doctorName: 'Dr. Shreya Patel',
  patientId: 'p1',
  patientAccountUid: 'forged',
  patientName: 'Wrong name',
  appointmentId: null,
  location: 'c1',
  locationName: 'Vakhariya Ayurveda',
  date: '2026-12-07',
  content,
  version: 1,
  ...extra,
});

beforeEach(() => {
  fs = new FakeFirestore();
  stubFetch([['firestore.test', fs.handle]]);
  seed('doctors/d1', {
    uid: 'doc1',
    firstName: 'Shreya',
    lastName: 'Patel',
    qualifications: ['BAMS', 'MD (Ayu)'],
    registration: { number: 'GBI-1234', council: 'Gujarat Board' },
  });
  seed('clinics/c1', { name: 'Vakhariya Ayurveda', location: { address: 'Ring Road, Surat' } });
  seed('patients/p1', {
    name: 'Priya Shah',
    accountUid: 'pat1',
    ownerUid: 'pat1',
    gender: 'female',
  });
  seed('careLinks/doc1_p1', { doctorUid: 'doc1', patientId: 'p1' });
  seed('prescriptions/r1', draft());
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

async function call(method: string, path: string, uid?: string, claims = {}) {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (uid) headers['authorization'] = `Bearer ${await token(uid, claims)}`;
  const req = new Request(`https://api.test${path}`, {
    method,
    headers,
    body: method === 'POST' ? '{}' : undefined,
  });
  const { ctx, settle } = makeCtx();
  const res = await worker.fetch(req as Parameters<typeof worker.fetch>[0], env, ctx);
  await settle();
  return { status: res.status, body: (await res.json()) as Record<string, any> };
}
const finalize = (id: string, uid = 'doc1') =>
  call('POST', `/rx/${id}/finalize`, uid, { doctor: true });

describe('POST /rx/:id/finalize', () => {
  it("a family member's prescription is visible to the account holder who added them", async () => {
    seed('patients/kid', { name: 'Aarav Shah', accountUid: null, ownerUid: 'pat1' });
    seed('careLinks/doc1_kid', { doctorUid: 'doc1', patientId: 'kid' });
    seed('prescriptions/rk', draft({ patientId: 'kid' }));
    expect((await finalize('rk')).status).toBe(200);
    expect(rx('rk')).toMatchObject({ patientAccountUid: 'pat1', patientName: 'Aarav Shah' });
  });

  it('freezes the draft with patient fields from the record, a letterhead and a code', async () => {
    const res = await finalize('r1');
    expect(res.status).toBe(200);
    expect(res.body['verifyCode']).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    const r = rx('r1');
    expect(r).toMatchObject({
      status: 'final',
      version: 1,
      patientAccountUid: 'pat1',
      patientName: 'Priya Shah',
      patientAgeSex: 'Female',
    });
    expect(r['content'].diagnosis.roga).toBe('Amlapitta');
    expect(r['content'].medicines).toHaveLength(1);
    expect(r['layout'].header).toMatchObject({
      doctorName: 'Dr. Shreya Patel',
      clinicName: 'Vakhariya Ayurveda',
      registration: 'Reg. No. GBI-1234, Gujarat Board',
    });
    expect(fs.paths('notifications/pat1/items/')).toHaveLength(1);
  });

  it('uses the saved template for the clinic', async () => {
    seed('prescriptionTemplates/doc1_c1', {
      language: 'en+gu',
      version: 3,
      header: { phone: '0261 555' },
    });
    await finalize('r1');
    expect(rx('r1')['layout']).toMatchObject({ language: 'en+gu', version: 3 });
    expect(rx('r1')['layout'].header).toMatchObject({
      phone: '0261 555',
      clinicName: 'Vakhariya Ayurveda',
    });
  });

  it('refuses other doctors, issued prescriptions and empty ones', async () => {
    expect((await finalize('r1', 'doc2')).status).toBe(404);
    expect((await call('POST', '/rx/r1/finalize', 'pat1')).status).toBe(403);
    seed('prescriptions/r2', draft({ content: emptyContent() }));
    expect((await finalize('r2')).status).toBe(400);
    expect((await finalize('r1')).status).toBe(200);
    expect((await finalize('r1')).status).toBe(409);
  });

  it('needs a care link', async () => {
    fs.docs.delete('careLinks/doc1_p1');
    expect((await finalize('r1')).status).toBe(404);
  });

  it('an amendment replaces the earlier version once', async () => {
    await finalize('r1');
    seed('prescriptions/r2', draft({ supersedes: 'r1' }));
    seed('prescriptions/r3', draft({ supersedes: 'r1' }));
    const res = await finalize('r2');
    expect(res.status).toBe(200);
    expect(res.body['version']).toBe(2);
    expect(rx('r1')['supersededBy']).toBe('r2');
    expect((await finalize('r3')).status).toBe(409);
  });
});

describe('GET /rx/verify/:code', () => {
  it('confirms a current prescription without clinical content', async () => {
    const { body } = await finalize('r1');
    const res = await call('GET', `/rx/verify/${body['verifyCode'].toLowerCase()}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      valid: true,
      replaced: false,
      doctorName: 'Dr. Shreya Patel',
      qualifications: 'BAMS, MD (Ayu)',
      registration: 'Reg. No. GBI-1234, Gujarat Board',
      clinicName: 'Vakhariya Ayurveda',
      date: '2026-12-07',
      version: 1,
      patientInitials: 'P. S.',
    });
  });

  it('flags a replaced prescription, and 404s unknown or draft codes', async () => {
    const { body } = await finalize('r1');
    seed('prescriptions/r2', draft({ supersedes: 'r1' }));
    await finalize('r2');
    const old = await call('GET', `/rx/verify/${body['verifyCode']}`);
    expect(old.body).toMatchObject({ valid: false, replaced: true });
    expect((await call('GET', '/rx/verify/AAAA-AAAA')).status).toBe(404);
    expect((await call('GET', '/rx/verify/not-a-code')).status).toBe(404);
  });
});
