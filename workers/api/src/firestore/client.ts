import type { Env } from '../env';
import { SCOPES, serviceAccountToken } from '../google/access-token';
import { decodeFields, encodeFields, encodeValue, serverTimeFields, type Fields } from './values';

export interface FsDoc<T = Record<string, unknown>> {
  id: string;
  path: string;
  data: T;
  /** Last write time; pass as `ifUpdateTime` to write only if nobody changed it since. */
  updateTime?: string;
}

/**
 * A write inside one atomic `commit` (all succeed or none). `ifUpdateTime` makes
 * the whole commit fail if that document changed after it was read (optimistic
 * concurrency, used by booking transitions).
 */
export type FsWrite =
  | { op: 'create'; path: string; data: Record<string, unknown> }
  | { op: 'set'; path: string; data: Record<string, unknown>; ifUpdateTime?: string }
  | { op: 'update'; path: string; data: Record<string, unknown>; ifUpdateTime?: string }
  | { op: 'delete'; path: string; mustExist?: boolean; ifUpdateTime?: string };

export type FsFilter = [
  field: string,
  op:
    'EQUAL' | 'LESS_THAN' | 'LESS_THAN_OR_EQUAL' | 'GREATER_THAN' | 'GREATER_THAN_OR_EQUAL' | 'IN',
  value: unknown,
];

export class FirestoreError extends Error {
  constructor(
    readonly status: number,
    readonly grpcStatus: string,
    message: string,
  ) {
    super(message);
  }
  /** A `create` hit an existing document (used for idempotency). */
  get alreadyExists(): boolean {
    return this.grpcStatus === 'ALREADY_EXISTS' || (this.status === 409 && !this.grpcStatus);
  }
  /** An `ifUpdateTime` / `mustExist` precondition failed: someone else changed it first. */
  get conflict(): boolean {
    return this.grpcStatus === 'FAILED_PRECONDITION' || this.grpcStatus === 'ABORTED';
  }
  get notFound(): boolean {
    return this.status === 404 || this.grpcStatus === 'NOT_FOUND';
  }
  /** The free daily quota is used up (resets at midnight Pacific, 13:30 IST). */
  get quotaExceeded(): boolean {
    return this.status === 429 || this.grpcStatus === 'RESOURCE_EXHAUSTED';
  }
}

/**
 * Small Firestore REST client for the Worker (no Admin SDK in Workers).
 * Authenticated as the least-privilege service account, so it bypasses
 * security rules: every caller check happens in the route before a write.
 */
export class Firestore {
  private readonly root: string;
  private readonly base: string;

  constructor(private readonly env: Env) {
    const project = env.FIREBASE_PROJECT_ID;
    this.root = `projects/${project}/databases/(default)/documents`;
    const host = env.FIRESTORE_EMULATOR_HOST
      ? `http://${env.FIRESTORE_EMULATOR_HOST}`
      : 'https://firestore.googleapis.com';
    this.base = `${host}/v1/${this.root}`;
  }

  async get<T = Record<string, unknown>>(path: string): Promise<FsDoc<T> | null> {
    try {
      const doc = await this.call<{ name: string; fields?: Fields; updateTime?: string }>(
        'GET',
        `/${path}`,
      );
      return this.toDoc<T>(doc);
    } catch (err) {
      if (err instanceof FirestoreError && err.notFound) return null;
      throw err;
    }
  }

  /** Atomically applies writes; `SERVER_TIME` values become request-time transforms. */
  async commit(writes: FsWrite[]): Promise<void> {
    await this.call('POST', ':commit', { writes: writes.map((w) => this.toWrite(w)) });
  }

  create(path: string, data: Record<string, unknown>): Promise<void> {
    return this.commit([{ op: 'create', path, data }]);
  }

  /** Simple structured query on one collection (or a collection group). */
  async query<T = Record<string, unknown>>(
    collection: string,
    opts: {
      where?: FsFilter[];
      orderBy?: [string, 'ASCENDING' | 'DESCENDING'][];
      limit?: number;
      parent?: string;
      allDescendants?: boolean;
    } = {},
  ): Promise<FsDoc<T>[]> {
    const filters = (opts.where ?? []).map(([field, op, value]) => ({
      fieldFilter: { field: { fieldPath: field }, op, value: encodeValue(value) },
    }));
    const structuredQuery: Record<string, unknown> = {
      from: [{ collectionId: collection, allDescendants: opts.allDescendants ?? false }],
    };
    if (filters.length === 1) structuredQuery['where'] = filters[0];
    if (filters.length > 1) structuredQuery['where'] = { compositeFilter: { op: 'AND', filters } };
    if (opts.orderBy) {
      structuredQuery['orderBy'] = opts.orderBy.map(([f, d]) => ({
        field: { fieldPath: f },
        direction: d,
      }));
    }
    if (opts.limit) structuredQuery['limit'] = opts.limit;
    const suffix = opts.parent ? `/${opts.parent}:runQuery` : ':runQuery';
    const rows = await this.call<
      { document?: { name: string; fields?: Fields; updateTime?: string } }[]
    >('POST', suffix, {
      structuredQuery,
    });
    return rows.filter((r) => r.document).map((r) => this.toDoc<T>(r.document!));
  }

  private toWrite(w: FsWrite): Record<string, unknown> {
    const name = `${this.root}/${w.path}`;
    if (w.op === 'delete') {
      const current = w.ifUpdateTime
        ? { updateTime: w.ifUpdateTime }
        : w.mustExist
          ? { exists: true }
          : undefined;
      return { delete: name, ...(current ? { currentDocument: current } : {}) };
    }
    const write: Record<string, unknown> = { update: { name, fields: encodeFields(w.data) } };
    if (w.op === 'create') write['currentDocument'] = { exists: false };
    if (w.op !== 'create' && w.ifUpdateTime)
      write['currentDocument'] = { updateTime: w.ifUpdateTime };
    if (w.op === 'update') {
      write['currentDocument'] ??= { exists: true };
      write['updateMask'] = {
        fieldPaths: Object.keys(w.data)
          .filter((k) => !serverTimeFields(w.data).includes(k))
          .map(quotePath),
      };
    }
    const times = serverTimeFields(w.data);
    if (times.length) {
      write['updateTransforms'] = times.map((fieldPath) => ({
        fieldPath: quotePath(fieldPath),
        setToServerValue: 'REQUEST_TIME',
      }));
    }
    return write;
  }

  private toDoc<T>(doc: { name: string; fields?: Fields; updateTime?: string }): FsDoc<T> {
    const path = doc.name.slice(doc.name.indexOf('/documents/') + '/documents/'.length);
    return {
      id: path.slice(path.lastIndexOf('/') + 1),
      path,
      data: decodeFields(doc.fields ?? {}) as T,
      ...(doc.updateTime ? { updateTime: doc.updateTime } : {}),
    };
  }

  private async call<T>(method: string, suffix: string, body?: unknown): Promise<T> {
    const token = this.env.FIRESTORE_EMULATOR_HOST
      ? 'owner'
      : await serviceAccountToken(this.env, [SCOPES.datastore]);
    const res = await fetch(`${this.base}${suffix}`, {
      method,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload = (await res.json().catch(() => ({}))) as unknown;
    if (!res.ok) {
      // runQuery reports errors inside an array; other calls as a plain object.
      type Err = { error?: { status?: string; message?: string } };
      const e = (Array.isArray(payload) ? (payload[0] as Err) : (payload as Err))?.error;
      throw new FirestoreError(
        res.status,
        e?.status ?? '',
        `Firestore ${res.status}${e?.message ? `: ${e.message}` : ''}`,
      );
    }
    return payload as T;
  }
}

/** Field paths with characters outside [A-Za-z0-9_] must be back-quoted. */
function quotePath(path: string): string {
  return path
    .split('.')
    .map((seg) =>
      /^[A-Za-z_][A-Za-z0-9_]*$/.test(seg) ? seg : `\`${seg.replace(/[`\\]/g, '\\$&')}\``,
    )
    .join('.');
}
