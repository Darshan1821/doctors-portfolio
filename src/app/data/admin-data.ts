import { Injectable, inject } from '@angular/core';
import {
  QueryConstraint,
  WhereFilterOp,
  addDoc,
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { FIRESTORE } from '../core/firebase/firestore-full.providers';
import { withId } from './firestore-helpers';

export type Filter = [field: string, op: WhereFilterOp, value: unknown];

export interface ListOptions {
  where?: Filter[];
  /** Note: ordering excludes documents that lack the field; sort in memory when unsure. */
  orderBy?: [field: string, direction?: 'asc' | 'desc'];
  limit?: number;
}

function constraints(opts: ListOptions = {}): QueryConstraint[] {
  const out: QueryConstraint[] = (opts.where ?? []).map(([f, op, v]) => where(f, op, v));
  if (opts.orderBy) out.push(orderBy(opts.orderBy[0], opts.orderBy[1] ?? 'asc'));
  if (opts.limit) out.push(limit(opts.limit));
  return out;
}

/**
 * Firestore access for the admin area (full SDK, provided on the admin route).
 * Security rules are the real gate: catalogue, settings, moderation fields and
 * queries are admin-writable; clinical collections are never readable here.
 */
@Injectable()
export class AdminData {
  private readonly db = inject(FIRESTORE);

  async list<T>(path: string, opts?: ListOptions): Promise<T[]> {
    const snap = await getDocs(query(collection(this.db, path), ...constraints(opts)));
    return snap.docs.map((d) => withId<T>(d));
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

  /** New document with an auto id; returns the id. */
  async create(path: string, data: Record<string, unknown>): Promise<string> {
    const ref = await addDoc(collection(this.db, path), clean(data));
    return ref.id;
  }

  /** Updates listed fields only (other apps' fields are left untouched). */
  async update(path: string, data: Record<string, unknown>): Promise<void> {
    await updateDoc(doc(this.db, path), clean(data));
  }

  /** Merge-writes a singleton document such as `settings/site`. */
  async merge(path: string, data: Record<string, unknown>): Promise<void> {
    await setDoc(
      doc(this.db, path),
      { ...clean(data), updatedAt: serverTimestamp() },
      { merge: true },
    );
  }
}

/** Firestore rejects `undefined`; drop those keys (use `null` to clear a field). */
function clean(data: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
}
