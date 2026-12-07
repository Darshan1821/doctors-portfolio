import { Injectable, inject } from '@angular/core';
import {
  QueryConstraint,
  WhereFilterOp,
  addDoc,
  collection,
  deleteDoc,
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
 * Firestore access for the signed-in areas (full SDK, provided on the admin and
 * doctor routes). Security rules are the real gate: the admin may edit the
 * catalogue, settings and moderation fields; a doctor only their own profile,
 * schedules, leaves, settings, FAQs and blog posts. Clinical collections are
 * never read through here.
 */
@Injectable()
export class FirestoreData {
  private readonly db = inject(FIRESTORE);

  /** Server time placeholder for a field value (e.g. legacy `createdDate`). */
  now(): unknown {
    return serverTimestamp();
  }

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

  /** New document with an auto id (stamped `createdAt` unless given); returns the id. */
  async create(path: string, data: Record<string, unknown>): Promise<string> {
    const ref = await addDoc(collection(this.db, path), {
      createdAt: serverTimestamp(),
      ...clean(data),
    });
    return ref.id;
  }

  /** Updates listed fields only (other apps' fields are left untouched). */
  async update(path: string, data: Record<string, unknown>): Promise<void> {
    await updateDoc(doc(this.db, path), clean(data));
  }

  /** Replaces the whole document (creates it if missing). */
  async set(path: string, data: Record<string, unknown>): Promise<void> {
    await setDoc(doc(this.db, path), { ...clean(data), updatedAt: serverTimestamp() });
  }

  async remove(path: string): Promise<void> {
    await deleteDoc(doc(this.db, path));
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
