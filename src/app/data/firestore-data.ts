import { Injectable, inject } from '@angular/core';
import {
  QueryConstraint,
  WhereFilterOp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  documentId,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
} from 'firebase/firestore';
import { FIRESTORE } from '../core/firebase/firestore-full.providers';
import { withId } from './firestore-helpers';

/** Use `ID` as the field to filter on the document id (e.g. date-keyed holidays). */
export const ID = '__id__';

export type Filter = [field: string, op: WhereFilterOp, value: unknown];

export interface ListOptions {
  where?: Filter[];
  /** Note: ordering excludes documents that lack the field; sort in memory when unsure. */
  orderBy?: [field: string, direction?: 'asc' | 'desc'];
  limit?: number;
  /** Cursor: the `orderBy` value of the last row already shown (paging). */
  startAfter?: unknown;
}

function constraints(opts: ListOptions = {}): QueryConstraint[] {
  const out: QueryConstraint[] = (opts.where ?? []).map(([f, op, v]) =>
    where(f === ID ? documentId() : f, op, v),
  );
  if (opts.orderBy) out.push(orderBy(opts.orderBy[0], opts.orderBy[1] ?? 'asc'));
  if (opts.startAfter !== undefined) out.push(startAfter(opts.startAfter));
  if (opts.limit) out.push(limit(opts.limit));
  return out;
}

/** How long a cached read is reused within one session of the admin or doctor area. */
const CACHE_MS = 5 * 60 * 1000;

/**
 * Firestore access for the signed-in areas (full SDK, provided on the admin and
 * doctor routes). Security rules are the real gate: the admin may edit the
 * catalogue, settings and moderation fields; a doctor only their own profile,
 * schedules, leaves, settings, FAQs and blog posts. Clinical collections are
 * never read through here.
 */
@Injectable()
export class FirestoreData {
  private readonly db = inject(FIRESTORE);
  /** Opt-in read cache (see `cachedList`); keyed by path + options. */
  private readonly cache = new Map<string, { at: number; value: Promise<unknown> }>();

  /** Server time placeholder for a field value (e.g. legacy `createdDate`). */
  now(): unknown {
    return serverTimestamp();
  }

  async list<T>(path: string, opts?: ListOptions): Promise<T[]> {
    const snap = await getDocs(query(collection(this.db, path), ...constraints(opts)));
    return snap.docs.map((d) => withId<T>(d));
  }

  /**
   * `list()` shared across the pages of one session: several pages show the same
   * clinics, doctors or schedules, and each page visit would otherwise read them again.
   * Writes made through this service clear the affected entries, so a page that saves
   * and reloads still sees its change. Use only where a few minutes' lag behind other
   * people's edits is harmless; never for lists changed by the Worker (applications,
   * claims) or by other users while the page is open.
   */
  cachedList<T>(path: string, opts?: ListOptions): Promise<T[]> {
    const key = `${path}?${JSON.stringify(opts ?? {})}`;
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.value as Promise<T[]>;
    const value = this.list<T>(path, opts);
    this.cache.set(key, { at: Date.now(), value });
    value.catch(() => this.cache.delete(key));
    return value;
  }

  /** `get()` with the same session cache as `cachedList`. */
  cachedGet<T>(path: string): Promise<T | undefined> {
    const key = `${path}#doc`;
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.value as Promise<T | undefined>;
    const value = this.get<T>(path);
    this.cache.set(key, { at: Date.now(), value });
    value.catch(() => this.cache.delete(key));
    return value;
  }

  /** Drops cached reads under the top-level collection of `path` (coarse, but always safe). */
  invalidate(path: string): void {
    const root = path.split('/')[0];
    for (const key of this.cache.keys()) {
      if (key.split(/[/?#]/)[0] === root) this.cache.delete(key);
    }
  }

  async get<T>(path: string): Promise<T | undefined> {
    const snap = await getDoc(doc(this.db, path));
    return snap.exists() ? withId<T>(snap) : undefined;
  }

  async count(path: string, ...filters: Filter[]): Promise<number> {
    const snap = await getCountFromServer(
      query(collection(this.db, path), ...constraints({ where: filters })),
    );
    return snap.data().count;
  }

  /** New document with an auto id (stamped `createdAt` unless given); returns the id. */
  async create(path: string, data: Record<string, unknown>): Promise<string> {
    const ref = await addDoc(collection(this.db, path), {
      createdAt: serverTimestamp(),
      ...clean(data),
    });
    this.invalidate(path);
    return ref.id;
  }

  /** Updates listed fields only (other apps' fields are left untouched). */
  async update(path: string, data: Record<string, unknown>): Promise<void> {
    await updateDoc(doc(this.db, path), clean(data));
    this.invalidate(path);
  }

  /** Replaces the whole document (creates it if missing). */
  async set(path: string, data: Record<string, unknown>): Promise<void> {
    await setDoc(doc(this.db, path), { ...clean(data), updatedAt: serverTimestamp() });
    this.invalidate(path);
  }

  async remove(path: string): Promise<void> {
    await deleteDoc(doc(this.db, path));
    this.invalidate(path);
  }

  /** Merge-writes a singleton document such as `settings/site`. */
  async merge(path: string, data: Record<string, unknown>): Promise<void> {
    await setDoc(
      doc(this.db, path),
      { ...clean(data), updatedAt: serverTimestamp() },
      { merge: true },
    );
    this.invalidate(path);
  }
}

/** Firestore rejects `undefined`; drop those keys (use `null` to clear a field). */
function clean(data: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
}
