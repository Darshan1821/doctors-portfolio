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

const appt = (extra: Record<string, unknown> = {}) => ({
  doctorId: 'd1',
  doctorUid: 'doc1',
  doctorName: 'Dr. Shreya Patel',
  patientId: 'p1',
  patientAccountUid: 'pat1',
  patientName: 'Priya Shah',
  location: 'c1',
  locationName: 'Vakhariya Ayurveda',
  date: new Date(Date.now() - 86_400_000).toISOString().slice(0, 10),
  status: 'COMPLETED',
  ...extra,
});

beforeEach(() => {
  fs = new FakeFirestore();
  stubFetch([['firestore.test', fs.handle]]);
  seed('appointments/a1', appt());
  seed('appointments/a2', appt({ status: 'CONFIRMED' }));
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

async function call(path: string, body: unknown, uid?: string, claims = {}) {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (uid) headers['authorization'] = `Bearer ${await token(uid, claims)}`;
  const req = new Request(`https://api.test${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const { ctx, settle } = makeCtx();
  const res = await worker.fetch(req as Parameters<typeof worker.fetch>[0], env, ctx);
  await settle();
  return { status: res.status, body: (await res.json()) as Record<string, any> };
}

const patient = (b: unknown) => call('/feedback', b, 'pat1');
const doctor = (path: string, b: unknown, uid = 'doc1') => call(path, b, uid, { doctor: true });
const good = {
  appointmentId: 'a1',
  rating: 5,
  text: 'Very caring and thorough.',
  publishConsent: true,
};

describe('feedback', () => {
  it('lets the patient rate a completed visit once', async () => {
    expect((await patient(good)).status).toBe(201);
    expect(doc('feedback/a1')).toMatchObject({
      rating: 5,
      doctorUid: 'doc1',
      patientAccountUid: 'pat1',
      publishConsent: true,
      testimonialStatus: 'none',
      doctorReply: null,
    });
    expect((await patient(good)).status).toBe(409);
  });

  it('refuses other patients, unfinished visits and bad ratings', async () => {
    expect((await call('/feedback', good, 'someone')).status).toBe(404);
    expect((await patient({ ...good, appointmentId: 'a2' })).status).toBe(409);
    expect((await patient({ ...good, rating: 6 })).status).toBe(400);
    expect((await patient({ ...good, text: 'ok' })).status).toBe(400); // consent needs words
    expect((await patient({ ...good, text: '', publishConsent: false })).status).toBe(201);
  });

  it('lets the doctor reply and publish with consent, with a public name only', async () => {
    await patient(good);
    expect((await doctor('/feedback/a1/reply', { reply: 'Thank you!' })).status).toBe(200);
    expect(doc('feedback/a1')!['doctorReply']).toBe('Thank you!');
    expect((await doctor('/feedback/a1/reply', { reply: 'x' }, 'doc2')).status).toBe(404);

    expect((await doctor('/feedback/a1/publish', { publish: true })).status).toBe(200);
    expect(doc('testimonials/a1')).toMatchObject({
      displayName: 'Priya S.',
      ratings: 5,
      published: true,
      clinicName: 'Vakhariya Ayurveda',
    });
    expect(doc('feedback/a1')!['testimonialStatus']).toBe('published');
  });

  it('never publishes without consent; withdrawing consent hides it', async () => {
    await patient({ ...good, publishConsent: false });
    expect((await doctor('/feedback/a1/publish', { publish: true })).status).toBe(403);
    expect(doc('testimonials/a1')).toBeUndefined();
    // Hiding something never shown writes no testimonial.
    expect((await doctor('/feedback/a1/publish', { publish: false })).status).toBe(200);
    expect(doc('testimonials/a1')).toBeUndefined();

    expect((await call('/feedback/a1/consent', { publishConsent: true }, 'pat1')).status).toBe(200);
    await doctor('/feedback/a1/publish', { publish: true });
    expect(doc('testimonials/a1')!['published']).toBe(true);
    expect((await call('/feedback/a1/consent', { publishConsent: false }, 'pat1')).status).toBe(
      200,
    );
    expect(doc('testimonials/a1')!['published']).toBe(false);
    expect(doc('feedback/a1')).toMatchObject({
      publishConsent: false,
      testimonialStatus: 'hidden',
    });
  });
});
