import type { Env } from '../env';
import { SCOPES, serviceAccountToken } from './access-token';

/** The subset of an Identity Toolkit user record the admin needs (no clinical data exists here). */
export interface AuthUser {
  uid: string;
  email: string | null;
  name: string | null;
  photoUrl: string | null;
  disabled: boolean;
  createdAt: string | null;
  lastLoginAt: string | null;
  claims: Record<string, unknown>;
}

interface RawUser {
  localId: string;
  email?: string;
  displayName?: string;
  photoUrl?: string;
  disabled?: boolean;
  createdAt?: string;
  lastLoginAt?: string;
  customAttributes?: string;
}

export class IdentityError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Firebase Auth admin operations over the Identity Toolkit REST API (no Admin SDK
 * in Workers). The service account needs the "Firebase Authentication Admin" role.
 */
export class Identity {
  private readonly base: string;

  constructor(private readonly env: Env) {
    const host = env.AUTH_EMULATOR_HOST
      ? `http://${env.AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com`
      : 'https://identitytoolkit.googleapis.com';
    this.base = `${host}/v1/projects/${env.FIREBASE_PROJECT_ID}`;
  }

  async getUser(uid: string): Promise<AuthUser | null> {
    const res = await this.call<{ users?: RawUser[] }>('POST', '/accounts:lookup', {
      localId: [uid],
    });
    const raw = res.users?.[0];
    return raw ? toUser(raw) : null;
  }

  /** One page of users, newest API order (Identity Toolkit pages by uid). */
  async listUsers(
    pageToken?: string,
    max = 100,
  ): Promise<{ users: AuthUser[]; nextPageToken?: string }> {
    const q = new URLSearchParams({ maxResults: String(max) });
    if (pageToken) q.set('nextPageToken', pageToken);
    const res = await this.call<{ users?: RawUser[]; nextPageToken?: string }>(
      'GET',
      `/accounts:batchGet?${q}`,
    );
    return { users: (res.users ?? []).map(toUser), nextPageToken: res.nextPageToken || undefined };
  }

  /**
   * Merges `changes` into the user's custom claims (`false`/`null` removes a claim).
   * Returns the resulting claims.
   */
  async updateClaims(
    uid: string,
    changes: Record<string, boolean | null>,
    opts: { revokeSessions?: boolean } = {},
  ): Promise<Record<string, unknown>> {
    const user = await this.getUser(uid);
    if (!user) throw new IdentityError(404, 'User not found.');
    const claims: Record<string, unknown> = { ...user.claims };
    for (const [k, v] of Object.entries(changes)) {
      if (v) claims[k] = true;
      else delete claims[k];
    }
    await this.call('POST', '/accounts:update', {
      localId: uid,
      customAttributes: JSON.stringify(claims),
      // Signing out everywhere makes a removed role take effect immediately.
      ...(opts.revokeSessions ? { validSince: String(Math.floor(Date.now() / 1000)) } : {}),
    });
    return claims;
  }

  private async call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const token = this.env.AUTH_EMULATOR_HOST
      ? 'owner'
      : await serviceAccountToken(this.env, [SCOPES.identity]);
    const res = await fetch(`${this.base}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    if (!res.ok) {
      const message = payload.error?.message ?? `Identity Toolkit ${res.status}`;
      throw new IdentityError(
        res.status,
        message === 'USER_NOT_FOUND' ? 'User not found.' : message,
      );
    }
    return payload as T;
  }
}

function toUser(raw: RawUser): AuthUser {
  let claims: Record<string, unknown> = {};
  try {
    claims = raw.customAttributes
      ? (JSON.parse(raw.customAttributes) as Record<string, unknown>)
      : {};
  } catch {
    claims = {};
  }
  const ms = (v?: string) => (v ? new Date(Number(v)).toISOString() : null);
  return {
    uid: raw.localId,
    email: raw.email ?? null,
    name: raw.displayName ?? null,
    photoUrl: raw.photoUrl ?? null,
    disabled: raw.disabled === true,
    createdAt: ms(raw.createdAt),
    lastLoginAt: ms(raw.lastLoginAt),
    claims,
  };
}
