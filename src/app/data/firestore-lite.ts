import { DocumentReference, Query, getDoc, getDocs } from 'firebase/firestore/lite';
import { withId } from './firestore-helpers';

/** One-shot list read via Firestore Lite (public pages). */
export async function readList<T>(q: Query): Promise<T[]> {
  const snap = await getDocs(q);
  return snap.docs.map((d) => withId<T>(d));
}

/** One-shot document read; `undefined` when missing. */
export async function readDoc<T>(ref: DocumentReference): Promise<T | undefined> {
  const snap = await getDoc(ref);
  return snap.exists() ? withId<T>(snap) : undefined;
}
