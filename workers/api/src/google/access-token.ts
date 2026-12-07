import { SignJWT, importPKCS8 } from 'jose';
import type { Env } from '../env';

export const SCOPES = {
  datastore: 'https://www.googleapis.com/auth/datastore',
  messaging: 'https://www.googleapis.com/auth/firebase.messaging',
  identity: 'https://www.googleapis.com/auth/identitytoolkit',
} as const;

interface CachedToken {
  token: string;
  expiresAt: number;
}

const memory = new Map<string, CachedToken>();
const SAFETY_MS = 5 * 60_000;

/** Tests only. */
export function clearTokenCache(): void {
  memory.clear();
}

/**
 * OAuth access token for the least-privilege service account (JWT-bearer grant,
 * RS256 via WebCrypto). Cached in memory, then KV (about one KV write an hour per scope),
 * so most requests sign nothing.
 */
export async function serviceAccountToken(env: Env, scopes: string[]): Promise<string> {
  const scope = scopes.join(' ');
  const cacheKey = `gtoken:sa:${scope}`;
  return cachedToken(env, cacheKey, async () => {
    if (!env.GCP_SA_EMAIL || !env.GCP_SA_PRIVATE_KEY) {
      throw new Error('Service account is not configured (GCP_SA_EMAIL / GCP_SA_PRIVATE_KEY).');
    }
    const key = await importPKCS8(env.GCP_SA_PRIVATE_KEY.replace(/\\n/g, '\n'), 'RS256');
    const assertion = await new SignJWT({ scope })
      .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
      .setIssuer(env.GCP_SA_EMAIL)
      .setAudience('https://oauth2.googleapis.com/token')
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(key);
    return exchange({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion });
  });
}

/**
 * Access token for the clinic's own Google account (Gmail send + Drive files the
 * app created), from its long-lived OAuth refresh token.
 */
export async function clinicGoogleToken(env: Env): Promise<string> {
  return cachedToken(env, 'gtoken:clinic', () =>
    exchange({
      grant_type: 'refresh_token',
      client_id: env.GOOGLE_CLIENT_ID ?? '',
      client_secret: env.GOOGLE_CLIENT_SECRET ?? '',
      refresh_token: env.GOOGLE_REFRESH_TOKEN ?? '',
    }),
  );
}

async function cachedToken(
  env: Env,
  key: string,
  mint: () => Promise<CachedToken>,
): Promise<string> {
  const now = Date.now();
  const hit = memory.get(key);
  if (hit && hit.expiresAt - SAFETY_MS > now) return hit.token;

  const stored = await env.CACHE.get<CachedToken>(key, 'json').catch(() => null);
  if (stored && stored.expiresAt - SAFETY_MS > now) {
    memory.set(key, stored);
    return stored.token;
  }

  const fresh = await mint();
  memory.set(key, fresh);
  const ttl = Math.floor((fresh.expiresAt - now) / 1000);
  if (ttl >= 60)
    await env.CACHE.put(key, JSON.stringify(fresh), { expirationTtl: ttl }).catch(() => undefined);
  return fresh.token;
}

async function exchange(form: Record<string, string>): Promise<CachedToken> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form),
  });
  const body = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
  };
  if (!res.ok || !body.access_token) {
    throw new Error(`Google token exchange failed (${res.status} ${body.error ?? ''})`.trim());
  }
  return { token: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000 };
}
