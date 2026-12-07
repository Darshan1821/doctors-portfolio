import { decodeFields, decodeValue, type Fields, type FsValue } from '../src/firestore/values';
import { ok, type Call } from './fakes';

interface Stored {
  fields: Fields;
  updateTime: string;
}

const ROOT = 'projects/demo-project/databases/(default)/documents';

/**
 * In-memory Firestore REST backend for Worker tests: GET, `:commit` (atomic, with
 * `exists` / `updateTime` preconditions, update masks and REQUEST_TIME transforms)
 * and `:runQuery` (EQUAL / IN / comparisons, AND, `parent`). Enough to run booking
 * flows end to end, including races, without the emulator.
 */
export class FakeFirestore {
  readonly docs = new Map<string, Stored>();
  private clock = 0;

  /** Seeds a document from plain data (encoded like the Worker would). */
  seed(path: string, fields: Fields): void {
    this.docs.set(path, { fields, updateTime: this.tick() });
  }

  data(path: string): Record<string, unknown> | undefined {
    const d = this.docs.get(path);
    return d ? decodeFields(d.fields) : undefined;
  }

  paths(prefix: string): string[] {
    return [...this.docs.keys()].filter((p) => p.startsWith(prefix));
  }

  private tick(): string {
    return new Date(Date.UTC(2026, 0, 1) + ++this.clock).toISOString();
  }

  /** Route handler for `stubFetch`. */
  readonly handle = async (call: Call): Promise<Response> => {
    const url = new URL(call.url);
    const rest = decodeURIComponent(url.pathname).split(`${ROOT}`)[1] ?? '';
    if (call.method === 'GET') {
      const path = rest.replace(/^\//, '');
      const d = this.docs.get(path);
      return d ? ok(this.wire(path, d)) : ok({ error: { status: 'NOT_FOUND' } }, 404);
    }
    if (rest.endsWith(':commit')) return this.commit(call.body as { writes: Write[] });
    if (rest.endsWith(':runQuery')) {
      const parent = rest.slice(0, -':runQuery'.length).replace(/^\//, '');
      return this.query(parent, (call.body as { structuredQuery: Query }).structuredQuery);
    }
    throw new Error(`FakeFirestore: unexpected ${call.method} ${call.url}`);
  };

  private wire(path: string, d: Stored) {
    return { name: `${ROOT}/${path}`, fields: d.fields, updateTime: d.updateTime };
  }

  private commit(body: { writes: Write[] }): Response {
    const next = new Map(this.docs);
    const time = this.tick();
    for (const w of body.writes) {
      const name = w.delete ?? w.update!.name;
      const path = name.slice(ROOT.length + 1);
      const cur = next.get(path);
      const pre = w.currentDocument;
      if (pre?.exists === false && cur) return ok({ error: { status: 'ALREADY_EXISTS' } }, 409);
      if (pre?.exists === true && !cur) return ok({ error: { status: 'NOT_FOUND' } }, 404);
      if (pre?.updateTime && cur?.updateTime !== pre.updateTime)
        return ok({ error: { status: 'FAILED_PRECONDITION' } }, 400);
      if (w.delete) {
        next.delete(path);
        continue;
      }
      let fields: Fields = { ...w.update!.fields };
      if (w.updateMask && cur) {
        fields = { ...cur.fields };
        for (const f of w.updateMask.fieldPaths) {
          const key = f.replace(/`/g, '');
          if (key in w.update!.fields) fields[key] = w.update!.fields[key];
          else delete fields[key];
        }
      }
      for (const t of w.updateTransforms ?? [])
        fields[t.fieldPath.replace(/`/g, '')] = { timestampValue: new Date().toISOString() };
      next.set(path, { fields, updateTime: time });
    }
    this.docs.clear();
    for (const [k, v] of next) this.docs.set(k, v);
    return ok({ commitTime: time });
  }

  private query(parent: string, q: Query): Response {
    const { collectionId } = q.from[0];
    const filters = q.where
      ? 'compositeFilter' in q.where
        ? q.where.compositeFilter.filters
        : [q.where]
      : [];
    let rows = [...this.docs.entries()].filter(([path, d]) => {
      const parts = path.split('/');
      if (parts.length % 2 !== 0) return false;
      const col = parts.slice(0, -1).join('/');
      if (col !== (parent ? `${parent}/${collectionId}` : collectionId)) return false;
      return filters.every((f) => match(d.fields, f.fieldFilter));
    });
    if (q.limit) rows = rows.slice(0, q.limit);
    if (!rows.length) return ok([{ readTime: new Date().toISOString() }]);
    return ok(rows.map(([path, d]) => ({ document: this.wire(path, d) })));
  }
}

function field(fields: Fields, path: string): unknown {
  let value: unknown = decodeFields(fields);
  for (const seg of path.split('.')) value = (value as Record<string, unknown> | undefined)?.[seg];
  return value;
}

function match(fields: Fields, f: FieldFilter): boolean {
  const actual = norm(field(fields, f.field.fieldPath));
  const expected = decodeValue(f.value);
  switch (f.op) {
    case 'EQUAL':
      return actual === norm(expected);
    case 'IN':
      return (expected as unknown[]).map(norm).includes(actual);
    case 'LESS_THAN':
      return (actual as number) < (norm(expected) as number);
    case 'LESS_THAN_OR_EQUAL':
      return (actual as number) <= (norm(expected) as number);
    case 'GREATER_THAN':
      return (actual as number) > (norm(expected) as number);
    case 'GREATER_THAN_OR_EQUAL':
      return (actual as number) >= (norm(expected) as number);
  }
  return false;
}

const norm = (v: unknown) => (v instanceof Date ? v.getTime() : v);

interface Write {
  update?: { name: string; fields: Fields };
  delete?: string;
  updateMask?: { fieldPaths: string[] };
  updateTransforms?: { fieldPath: string }[];
  currentDocument?: { exists?: boolean; updateTime?: string };
}
interface FieldFilter {
  field: { fieldPath: string };
  op: string;
  value: FsValue;
}
interface Query {
  from: { collectionId: string }[];
  where?:
    { fieldFilter: FieldFilter } | { compositeFilter: { filters: { fieldFilter: FieldFilter }[] } };
  limit?: number;
}
