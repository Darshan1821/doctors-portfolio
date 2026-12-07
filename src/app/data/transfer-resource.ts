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
 * `resource()` for prerendered pages.
 *
 * At build time the loaded value is written into TransferState. In the browser that
 * value is shown immediately, so hydration matches the prerendered HTML (no skeleton
 * flash, no hydration mismatch), and a fresh copy is fetched in the background so
 * content edited since the last deploy still appears.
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

  const res = resource<T, string>({
    params: () => key(),
    loader: async ({ params }) => {
      const value = server ? await memoised(params, () => loader(params)) : await loader(params);
      if (server) state.set(makeStateKey<T>(params), value);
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
