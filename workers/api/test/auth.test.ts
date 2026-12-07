import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { requireCaller, setKeySetForTests, verifyIdToken } from '../src/auth';
import { HttpError } from '../src/http';
import { makeEnv } from './fakes';

let key: CryptoKey;
const env = makeEnv({ FIREBASE_PROJECT_ID: 'demo-project' });

beforeAll(async () => {
  const pair = await generateKeyPair('RS256');
  key = pair.privateKey;
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'RS256' };
  setKeySetForTests(createLocalJWKSet({ keys: [jwk] }));
});
afterAll(() => setKeySetForTests(null));

function token(
  claims: Record<string, unknown> = {},
  opts: { aud?: string; iss?: string; exp?: string } = {},
) {
  return new SignJWT({
    auth_time: Math.floor(Date.now() / 1000) - 10,
    email: 'a@b.co',
    email_verified: true,
    ...claims,
  })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setSubject('uid-1')
    .setAudience(opts.aud ?? 'demo-project')
    .setIssuer(opts.iss ?? 'https://securetoken.google.com/demo-project')
    .setIssuedAt()
    .setExpirationTime(opts.exp ?? '1h')
    .sign(key);
}

const req = (t?: string) =>
  new Request('https://api.test/x', { headers: t ? { authorization: `Bearer ${t}` } : {} });

describe('verifyIdToken', () => {
  it('accepts a valid token and reads role claims', async () => {
    const caller = await verifyIdToken(await token({ doctor: true }), env);
    expect(caller).toMatchObject({ uid: 'uid-1', email: 'a@b.co', doctor: true, admin: false });
  });

  it.each([
    ['wrong audience', { aud: 'other' }],
    ['wrong issuer', { iss: 'https://securetoken.google.com/other' }],
    ['expired', { exp: '-1m' }],
  ])('rejects %s', async (_, opts) => {
    await expect(verifyIdToken(await token({}, opts), env)).rejects.toMatchObject({ status: 401 });
  });

  it('rejects tokens signed by another key', async () => {
    const other = (await generateKeyPair('RS256')).privateKey;
    const forged = await new SignJWT({ admin: true })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setSubject('uid-1')
      .setAudience('demo-project')
      .setIssuer('https://securetoken.google.com/demo-project')
      .setExpirationTime('1h')
      .sign(other);
    await expect(verifyIdToken(forged, env)).rejects.toBeInstanceOf(HttpError);
  });
});

describe('requireCaller', () => {
  it('401 without a token, 403 without the role', async () => {
    await expect(requireCaller(req(), env)).rejects.toMatchObject({ status: 401 });
    await expect(requireCaller(req(await token()), env, 'admin')).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      requireCaller(req(await token({ admin: true })), env, 'admin'),
    ).resolves.toMatchObject({ admin: true });
  });
});
