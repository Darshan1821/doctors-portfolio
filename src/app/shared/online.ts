import { DestroyRef, Signal, inject, signal } from '@angular/core';

/**
 * Whether the browser thinks it is online (`true` while prerendering). Firestore
 * answers from its cache when offline (often an empty list), so pages use this
 * to explain an empty result rather than trusting it.
 */
export function injectOnline(): Signal<boolean> {
  const online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  if (typeof window !== 'undefined') {
    const update = () => online.set(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    });
  }
  return online.asReadonly();
}
