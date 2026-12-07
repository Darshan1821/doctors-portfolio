import { Query, onSnapshot } from 'firebase/firestore';
import { Observable } from 'rxjs';
import { withId } from './firestore-helpers';

/** Realtime list (full SDK). Use only where live updates matter: calendars, inboxes. */
export function watchList<T>(q: Query): Observable<T[]> {
  return new Observable<T[]>((subscriber) =>
    onSnapshot(
      q,
      (snap) => subscriber.next(snap.docs.map((d) => withId<T>(d))),
      (err) => subscriber.error(err),
    ),
  );
}
