import { Prescription } from './rx';

/**
 * P9 PWA: the newest issued prescription is kept on this device so the patient
 * can show it at a pharmacy without a connection. Only one, only final ones,
 * and it is removed on sign-out (see AuthStore.signOut).
 */
const PREFIX = 'offline-rx:';

interface Saved {
  savedAt: string;
  rx: Prescription;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null; // blocked storage (private mode, policy)
  }
}

/** Keeps `rx` if it is final and at least as new as the saved one. */
export function keepOfflineRx(uid: string, rx: Prescription | null | undefined): void {
  const s = storage();
  if (!s || !uid || !rx || rx.status !== 'final' || !rx.layout || rx.supersededBy) return;
  const current = offlineRx(uid);
  if (current && current.id !== rx.id && newer(current, rx)) return;
  try {
    s.setItem(
      PREFIX + uid,
      JSON.stringify({ savedAt: new Date().toISOString(), rx } satisfies Saved),
    );
  } catch {
    // Quota full: offline copy is a convenience only.
  }
}

export function offlineRx(uid: string): Prescription | null {
  const raw = storage()?.getItem(PREFIX + uid);
  if (!raw) return null;
  try {
    const { rx } = JSON.parse(raw) as Saved;
    return {
      ...rx,
      finalizedAt: rx.finalizedAt ? new Date(rx.finalizedAt) : null,
      createdAt: rx.createdAt ? new Date(rx.createdAt) : undefined,
      updatedAt: rx.updatedAt ? new Date(rx.updatedAt) : undefined,
    };
  } catch {
    return null;
  }
}

export function clearOfflineRx(): void {
  const s = storage();
  if (!s) return;
  for (const key of Object.keys(s)) if (key.startsWith(PREFIX)) s.removeItem(key);
}

/** True if `a` is strictly newer than `b` (visit date, then issue time). */
function newer(a: Prescription, b: Prescription): boolean {
  if (a.date !== b.date) return a.date > b.date;
  return time(a.finalizedAt) > time(b.finalizedAt);
}

function time(d: Date | string | null | undefined): number {
  return d ? new Date(d).getTime() : 0;
}
