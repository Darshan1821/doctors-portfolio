import { afterEach, describe, expect, it, vi } from 'vitest';
import { CappedProvider, type EmailProvider } from '../src/email/provider';
import { buildMime, encodeHeader } from '../src/email/mime';
import { clearTokenCache, serviceAccountToken } from '../src/google/access-token';
import { folderFor, signCloudinary } from '../src/routes/cloudinary';
import { FakeKV, makeEnv, ok, stubFetch } from './fakes';
import { generateKeyPair, exportPKCS8 } from 'jose';

afterEach(() => {
  vi.unstubAllGlobals();
  clearTokenCache();
});

describe('Cloudinary signing', () => {
  it('matches the documented example signature', async () => {
    // https://cloudinary.com/documentation/authentication_signatures
    const sig = await signCloudinary(
      {
        eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop',
        public_id: 'sample_image',
        timestamp: '1315060510',
      },
      'abcd',
    );
    expect(sig).toBe('bfd09f95f331f558cbd1320e67aa8d488770583e');
  });

  it('limits folders by role', () => {
    expect(folderFor('clinic', 'u', true, false)).toBe('clinics');
    expect(folderFor('clinic', 'u', false, true)).toBeNull();
    expect(folderFor('doctor-profile', 'u1', false, true)).toBe('doctors/u1');
    expect(folderFor('blog', 'u1', false, false)).toBeNull();
    expect(folderFor('letterhead', 'u1', false, true)).toBe('letterheads/u1');
    expect(folderFor('letterhead', 'u1', true, false)).toBeNull();
    expect(folderFor('../etc', 'u1', true, true)).toBeNull();
  });
});

describe('email', () => {
  it('encodes non-ASCII subjects and blocks header injection', () => {
    expect(encodeHeader('Hello')).toBe('Hello');
    expect(encodeHeader('નમસ્તે')).toMatch(/^=\?UTF-8\?B\?.+\?=$/);
    expect(() =>
      buildMime('clinic@gmail.com', { to: 'a@b.co\r\nBcc: x@y.z', subject: 's', text: 't' }),
    ).toThrow();
    const mime = buildMime('clinic@gmail.com', {
      to: 'a@b.co',
      subject: 'Hi\r\nBcc: x@y.z',
      text: 'body',
    });
    expect(mime).not.toMatch(/\r\nBcc:/);
  });

  it('stops sending at the daily cap', async () => {
    const sent: string[] = [];
    const inner: EmailProvider = { send: async (m) => void sent.push(m.to) };
    const kv = new FakeKV() as unknown as KVNamespace;
    const capped = new CappedProvider(inner, kv, 2, () => new Date('2026-12-07T00:00:00Z'));
    await capped.send({ to: 'a@b.co', subject: 's', text: 't' });
    await capped.send({ to: 'a@b.co', subject: 's', text: 't' });
    await expect(capped.send({ to: 'a@b.co', subject: 's', text: 't' })).rejects.toThrow(/cap/);
    expect(sent).toHaveLength(2);
  });
});

describe('service-account token', () => {
  it('signs once, then serves from memory/KV until near expiry', async () => {
    const { privateKey } = await generateKeyPair('RS256', { extractable: true });
    const env = makeEnv({
      GCP_SA_EMAIL: 'sa@p.iam.gserviceaccount.com',
      GCP_SA_PRIVATE_KEY: await exportPKCS8(privateKey),
    });
    const calls = stubFetch([
      ['oauth2.googleapis.com/token', () => ok({ access_token: 'at-1', expires_in: 3600 })],
    ]);
    expect(await serviceAccountToken(env, ['s'])).toBe('at-1');
    expect(await serviceAccountToken(env, ['s'])).toBe('at-1');
    expect(calls).toHaveLength(1);
    clearTokenCache(); // new isolate: KV still has it
    expect(await serviceAccountToken(env, ['s'])).toBe('at-1');
    expect(calls).toHaveLength(1);
    const form = calls[0].body as URLSearchParams;
    expect(form.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:jwt-bearer');
  });
});

describe('Firestore quota errors', () => {
  it('reads the error inside a runQuery array and answers 503 busy', async () => {
    const { Firestore, FirestoreError } = await import('../src/firestore/client');
    const { errorResponse } = await import('../src/http');
    stubFetch([
      [
        ':runQuery',
        () =>
          new Response(
            JSON.stringify([
              { error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded.' } },
            ]),
            { status: 429 },
          ),
      ],
    ]);
    const db = new Firestore(makeEnv({ FIRESTORE_EMULATOR_HOST: 'localhost:8080' }));
    const err = await db
      .query('appointments', { where: [['status', 'EQUAL', 'HELD']] })
      .catch((e) => e);
    expect(err).toBeInstanceOf(FirestoreError);
    expect(err.quotaExceeded).toBe(true);
    expect(err.message).toBe('Firestore 429: Quota exceeded.');
    const res = errorResponse(err);
    expect(res.status).toBe(503);
    expect(res.headers.get('retry-after')).toBe('3600');
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('busy');
  });

  it('keeps other failures generic', async () => {
    const { errorResponse } = await import('../src/http');
    const res = errorResponse(new Error('boom'));
    expect(res.status).toBe(500);
  });
});
