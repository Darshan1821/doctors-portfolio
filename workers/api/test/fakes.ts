import { vi } from 'vitest';
import type { Env } from '../src/env';

/** In-memory KV with the subset of the API the Worker uses. */
export class FakeKV {
  readonly store = new Map<string, string>();
  async get(key: string, type?: 'json'): Promise<unknown> {
    const v = this.store.get(key);
    if (v === undefined) return null;
    return type === 'json' ? JSON.parse(v) : v;
  }
  async put(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }
  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }
}

/** In-memory FileStore (the Drive store has its own tests). */
export class FakeStore {
  readonly objects = new Map<string, Uint8Array>();
  async put(file: { bytes: Uint8Array; appId: string }): Promise<string> {
    const ref = `drive-${file.appId}`;
    this.objects.set(ref, file.bytes);
    return ref;
  }
  async get(ref: string): Promise<ReadableStream | null> {
    const bytes = this.objects.get(ref);
    return bytes ? new Blob([bytes]).stream() : null;
  }
  async delete(ref: string): Promise<void> {
    this.objects.delete(ref);
  }
}

export function makeEnv(overrides: Partial<Env> = {}): Env & { CACHE: FakeKV & KVNamespace } {
  return {
    CACHE: new FakeKV() as unknown as FakeKV & KVNamespace,
    FIREBASE_PROJECT_ID: 'demo-project',
    ALLOWED_ORIGINS: 'https://example.web.app,http://localhost:4200',
    ALLOWED_ORIGIN_PATTERN: '^https://example--[a-z0-9-]+\\.web\\.app$',
    SITE_URL: 'https://example.web.app',
    FIRESTORE_EMULATOR_HOST: 'firestore.test',
    TURNSTILE_SECRET: 'turnstile-secret',
    ADMIN_NOTIFY_EMAIL: 'admin@example.com',
    ...overrides,
  } as never;
}

export function makeCtx() {
  const pending: Promise<unknown>[] = [];
  return {
    ctx: {
      waitUntil: (p: Promise<unknown>) => pending.push(p),
      passThroughOnException() {},
    } as unknown as ExecutionContext,
    settle: () => Promise.allSettled(pending),
  };
}

export interface Call {
  url: string;
  method: string;
  body: unknown;
  headers: Headers;
}

/**
 * Stubs global fetch with a route table: the first matcher whose substring is in
 * the URL answers. Every call is recorded for assertions.
 */
export function stubFetch(
  routes: [match: string, reply: (call: Call) => Response | Promise<Response>][],
) {
  const calls: Call[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    let body: unknown = init?.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        /* keep raw */
      }
    }
    const call = { url, method: init?.method ?? 'GET', body, headers: new Headers(init?.headers) };
    calls.push(call);
    const route = routes.find(([m]) => url.includes(m));
    if (!route) throw new Error(`Unexpected fetch: ${call.method} ${url}`);
    return route[1](call);
  });
  vi.stubGlobal('fetch', fn);
  return calls;
}

export const ok = (body: unknown = {}, status = 200) => Response.json(body, { status });
