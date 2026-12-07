import { createRemoteJWKSet, decodeJwt, jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { Env } from './env';
import { forbidden, unauthorized } from './http';

export type Role = 'patient' | 'doctor' | 'admin';

export interface Caller {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
  admin: boolean;
  doctor: boolean;
}

/** Google's public keys for Firebase ID tokens; jose caches them per isolate and honours rotation. */
const FIREBASE_JWKS = createRemoteJWKSet(
  new URL(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
  ),
);

let keySetOverride: JWTVerifyGetKey | null = null;
/** Tests only: verify against a local key set instead of Google's. */
export function setKeySetForTests(keySet: JWTVerifyGetKey | null): void {
  keySetOverride = keySet;
}

/**
 * Verifies a Firebase ID token as the Admin SDK does: RS256 signature from Google's
 * securetoken keys, `aud` = project, `iss` = securetoken.google.com/<project>,
 * not expired, `sub` present and `auth_time` in the past.
 */
export async function verifyIdToken(token: string, env: Env): Promise<Caller> {
  const projectId = env.FIREBASE_PROJECT_ID;
  let payload: Record<string, unknown>;
  try {
    if (env.AUTH_EMULATOR === 'true') {
      // The Auth emulator issues unsigned tokens; never enabled in production config.
      payload = decodeJwt(token);
      if (payload['aud'] !== projectId) throw new Error('aud');
    } else {
      ({ payload } = await jwtVerify(token, keySetOverride ?? FIREBASE_JWKS, {
        algorithms: ['RS256'],
        audience: projectId,
        issuer: `https://securetoken.google.com/${projectId}`,
      }));
    }
  } catch {
    throw unauthorized('Your session has expired. Please sign in again.');
  }
  const sub = payload['sub'];
  const authTime = payload['auth_time'];
  if (typeof sub !== 'string' || !sub || sub.length > 128) throw unauthorized();
  if (typeof authTime === 'number' && authTime > Date.now() / 1000 + 60) throw unauthorized();
  return {
    uid: sub,
    email: typeof payload['email'] === 'string' ? payload['email'] : null,
    emailVerified: payload['email_verified'] === true,
    name: typeof payload['name'] === 'string' ? payload['name'] : null,
    admin: payload['admin'] === true,
    doctor: payload['doctor'] === true,
  };
}

function bearer(request: Request): string | null {
  const header = request.headers.get('authorization') ?? '';
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  return match ? match[1] : null;
}

/** The caller if a valid token was sent, `null` if none was sent; throws on an invalid token. */
export async function optionalCaller(request: Request, env: Env): Promise<Caller | null> {
  const token = bearer(request);
  return token ? verifyIdToken(token, env) : null;
}

export async function requireCaller(
  request: Request,
  env: Env,
  role: Role = 'patient',
): Promise<Caller> {
  const token = bearer(request);
  if (!token) throw unauthorized();
  const caller = await verifyIdToken(token, env);
  if (!hasRole(caller, role)) throw forbidden();
  return caller;
}

export function hasRole(caller: Caller, role: Role): boolean {
  if (role === 'patient') return true;
  return role === 'admin' ? caller.admin : caller.doctor;
}
