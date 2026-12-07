import type { DocumentData } from 'firebase/firestore/lite';

interface TimestampLike {
  toDate(): Date;
  seconds: number;
  nanoseconds: number;
}

const isTimestamp = (v: unknown): v is TimestampLike =>
  !!v &&
  typeof v === 'object' &&
  typeof (v as TimestampLike).toDate === 'function' &&
  typeof (v as TimestampLike).seconds === 'number';

/**
 * Recursively converts Firestore Timestamps (from either the lite or the full SDK)
 * to JS Dates.
 */
export function fromFirestore<T>(data: DocumentData): T {
  const walk = (value: unknown): unknown => {
    if (isTimestamp(value)) return value.toDate();
    if (Array.isArray(value)) return value.map(walk);
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v)]));
    }
    return value;
  };
  return walk(data) as T;
}

/** Shape shared by lite and full snapshots. */
interface SnapshotLike {
  id: string;
  data(): DocumentData | undefined;
}

export const withId = <T>(snap: SnapshotLike): T =>
  ({ ...fromFirestore<object>(snap.data() ?? {}), id: snap.id }) as T;
