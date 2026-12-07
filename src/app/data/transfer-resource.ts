import {
  PLATFORM_ID,
  Signal,
  TransferState,
  computed,
  inject,
  makeStateKey,
  resource,
} from '@angular/core';
import { isPlatformServer } from '@angular/common';

export interface TransferResource<T> {
  readonly value: Signal<T | undefined>;
  /** True only while there is nothing to show yet. */
  readonly isLoading: Signal<boolean>;
  readonly error: Signal<unknown>;
}

/**
 * Build-time memo: every prerendered page runs in a fresh app, and without this
 * each of the ~33 pages re-read the same collections (~2,000 reads a build on the
 * shared Spark quota of 50,000 a day). Keys are whole collections, read once per
 * build process. The site is static (no runtime SSR), so nothing goes stale.
 */
const buildMemo = new Map<string, Promise<unknown>>();

function memoised<T>(key: string, load: () => Promise<T>): Promise<T> {
  let p = buildMemo.get(key) as Promise<T> | undefined;
  if (!p) {
    p = load();
    buildMemo.set(key, p);
    p.catch(() => buildMemo.delete(key)); // let a later page retry a failed read
  }
  return p;
}

/**
 * How long a copy is trusted before a visitor's browser reads Firestore again.
 * Every public page shows several whole collections, so without this each visit
 * cost tens to hundreds of reads from the shared free quota. Edits made in the
 * admin or doctor areas reach visitors within this window.
 */
export const PUBLIC_FRESH_MS = 30 * 60 * 1000;
const STORE_PREFIX = 'pub:';

interface Stamped<T> {
  at: number;
  value: T;
}

function readStore<T>(key: string): Stamped<T> | undefined {
  try {
    const raw = localStorage.getItem(STORE_PREFIX + key);
    return raw ? (JSON.parse(raw) as Stamped<T>) : undefined;
  } catch {
    return undefined;
  }
}

function writeStore<T>(key: string, value: T): void {
  try {
    localStorage.setItem(STORE_PREFIX + key, JSON.stringify({ at: Date.now(), value }));
  } catch {
    // Private mode or storage full: just read Firestore next time.
  }
}

/**
 * `resource()` for prerendered pages.
 *
 * At build time the loaded value (and when it was read) is written into
 * TransferState. In the browser that value is shown immediately, so hydration
 * matches the prerendered HTML (no skeleton flash, no hydration mismatch).
 * Firestore is read again only when the newest copy available (from the build, or
 * kept in this browser from an earlier visit) is older than `PUBLIC_FRESH_MS`; the
 * result is kept in localStorage for the next page and the next visit.
 * Values travel as JSON: Dates arrive as ISO strings (the `date` pipe accepts both).
 */
export function transferResource<T>(
  key: () => string,
  loader: (key: string) => Promise<T>,
): TransferResource<T> {
  const state = inject(TransferState);
  const server = isPlatformServer(inject(PLATFORM_ID));

  const cached = (k: string): T | undefined =>
    server ? undefined : state.get(makeStateKey<T>(k), undefined);
  const builtAt = (k: string): number => state.get(makeStateKey<number>(`${k}@at`), 0);

  const res = resource<T, string>({
    params: () => key(),
    loader: async ({ params }) => {
      if (server) {
        const value = await memoised(params, () => loader(params));
        state.set(makeStateKey<T>(params), value);
        state.set(makeStateKey<number>(`${params}@at`), Date.now());
        return value;
      }
      const fresh = (at: number) => Date.now() - at < PUBLIC_FRESH_MS;
      const kept = readStore<T>(params);
      const built = cached(params);
      // Prefer whichever copy is newer; read Firestore only when neither is fresh.
      if (kept && fresh(kept.at) && kept.at >= builtAt(params)) return kept.value;
      if (built !== undefined && fresh(builtAt(params))) return built;
      const value = await loader(params);
      writeStore(params, value);
      return value;
    },
  });

  const value = computed(() => (res.hasValue() ? res.value() : cached(key())));
  return {
    value,
    isLoading: computed(() => value() === undefined && res.isLoading()),
    error: computed(() => (value() === undefined ? res.error() : undefined)),
  };
}
