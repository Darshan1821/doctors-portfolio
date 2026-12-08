/**
 * Direct access to the emulators for test setup: wipe, create Google users with
 * claims, and write documents as the owner (bypassing rules).
 */
export const PROJECT = 'demo-doctors-portfolio';
const AUTH = 'http://127.0.0.1:9099';
const FS = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents`;
const owner = { authorization: 'Bearer owner', 'content-type': 'application/json' };

type Value = Record<string, unknown>;

function enc(v: unknown): Value {
  if (v === null || v === undefined) return { nullValue: null };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number')
    return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'object')
    return {
      mapValue: {
        fields: Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, enc(x)])),
      },
    };
  return { stringValue: String(v) };
}

function dec(v: Value): unknown {
  if ('nullValue' in v) return null;
  if ('stringValue' in v) return v['stringValue'];
  if ('booleanValue' in v) return v['booleanValue'];
  if ('integerValue' in v) return Number(v['integerValue']);
  if ('doubleValue' in v) return v['doubleValue'];
  if ('timestampValue' in v) return new Date(v['timestampValue'] as string);
  if ('arrayValue' in v) return ((v['arrayValue'] as { values?: Value[] }).values ?? []).map(dec);
  if ('mapValue' in v)
    return decFields((v['mapValue'] as { fields?: Record<string, Value> }).fields);
  return undefined;
}

function decFields(fields: Record<string, Value> = {}): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).map(([k, x]) => [k, dec(x)]));
}

export async function reset(): Promise<void> {
  await fetch(`${FS.replace('/v1/', '/emulator/v1/')}`, { method: 'DELETE' });
  await fetch(`${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
}

export async function put(path: string, data: Record<string, unknown>): Promise<void> {
  const res = await fetch(`${FS}/${path}`, {
    method: 'PATCH',
    headers: owner,
    body: JSON.stringify({
      fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, enc(v)])),
    }),
  });
  if (!res.ok) throw new Error(`${path}: ${await res.text()}`);
}

export async function get(path: string): Promise<Record<string, unknown> | null> {
  const res = await fetch(`${FS}/${path}`, { headers: owner });
  if (res.status === 404) return null;
  const body = (await res.json()) as { fields?: Record<string, Value> };
  return decFields(body.fields);
}

/** A Google account in the Auth emulator; returns its uid. */
export async function googleUser(
  email: string,
  name: string,
  claims?: Record<string, unknown>,
): Promise<string> {
  const idToken = JSON.stringify({ sub: email, email, name, email_verified: true });
  const r = (await fetch(
    `${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=fake`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        requestUri: 'http://localhost',
        returnSecureToken: true,
        postBody: `id_token=${encodeURIComponent(idToken)}&providerId=google.com`,
      }),
    },
  ).then((x) => x.json())) as { localId?: string };
  if (!r.localId) throw new Error(`Could not create ${email}: ${JSON.stringify(r)}`);
  if (claims)
    await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:update`, {
      method: 'POST',
      headers: owner,
      body: JSON.stringify({ localId: r.localId, customAttributes: JSON.stringify(claims) }),
    });
  return r.localId;
}

/** India date, `days` from today (negative = past). */
export function istDay(days = 0): string {
  return new Date(Date.now() + 5.5 * 3600e3 + days * 86400e3).toISOString().slice(0, 10);
}
