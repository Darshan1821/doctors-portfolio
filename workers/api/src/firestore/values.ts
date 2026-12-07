/** Firestore REST `Value` encoding (https://firebase.google.com/docs/firestore/reference/rest/v1/Value). */
export type FsValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { stringValue: string }
  | { arrayValue: { values?: FsValue[] } }
  | { mapValue: { fields?: Record<string, FsValue> } };

export type Fields = Record<string, FsValue>;

/** Marker for a server-set timestamp; encoded as a field transform, not a value. */
export const SERVER_TIME = Symbol('serverTime');

export function encodeValue(value: unknown): FsValue {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  if (typeof value === 'string') return { stringValue: value };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encodeValue) } };
  if (typeof value === 'object')
    return { mapValue: { fields: encodeFields(value as Record<string, unknown>) } };
  throw new Error(`Cannot encode ${typeof value} for Firestore`);
}

/** Encodes a plain object, skipping `undefined` and SERVER_TIME (handled as transforms). */
export function encodeFields(data: Record<string, unknown>): Fields {
  const fields: Fields = {};
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined || value === SERVER_TIME) continue;
    fields[key] = encodeValue(value);
  }
  return fields;
}

export function serverTimeFields(data: Record<string, unknown>): string[] {
  return Object.entries(data)
    .filter(([, v]) => v === SERVER_TIME)
    .map(([k]) => k);
}

/** Timestamps decode to `Date`; integers to `number`. */
export function decodeValue(value: FsValue): unknown {
  if ('nullValue' in value) return null;
  if ('booleanValue' in value) return value.booleanValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('timestampValue' in value) return new Date(value.timestampValue);
  if ('stringValue' in value) return value.stringValue;
  if ('arrayValue' in value) return (value.arrayValue.values ?? []).map(decodeValue);
  if ('mapValue' in value) return decodeFields(value.mapValue.fields ?? {});
  // referenceValue, geoPointValue, bytesValue: unused by this app.
  return null;
}

export function decodeFields(fields: Fields): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, decodeValue(v)]));
}
