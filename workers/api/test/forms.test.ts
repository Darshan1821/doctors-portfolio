import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import type { Env } from '../src/env';
import { makeCtx, makeEnv, ok, stubFetch, type Call } from './fakes';

afterEach(() => vi.unstubAllGlobals());

const run = (req: Request, env: Env, ctx: ExecutionContext) =>
  worker.fetch(req as Parameters<typeof worker.fetch>[0], env, ctx);

const valid = {
  name: 'Asha Patel',
  email: 'Asha@Example.com',
  phone: '+91 98765 43210',
  message: 'Can I book Panchakarma next week?',
  turnstileToken: 'tok',
};

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request(`https://api.test${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://example.web.app', ...headers },
    body: JSON.stringify(body),
  });
}

const commits = (calls: Call[]) => calls.filter((c) => c.url.endsWith(':commit'));

function happyFetch(
  opts: { turnstile?: boolean; commitStatus?: number; doctor?: boolean; doctorUid?: string } = {},
) {
  return stubFetch([
    ['challenges.cloudflare.com', () => ok({ success: opts.turnstile ?? true })],
    [
      '/documents/doctors/',
      () =>
        opts.doctor === false
          ? ok({ error: { status: 'NOT_FOUND' } }, 404)
          : ok({
              name: 'projects/p/databases/(default)/documents/doctors/d1',
              fields: {
                firstName: { stringValue: 'Shreya' },
                lastName: { stringValue: 'M' },
                ...(opts.doctorUid ? { uid: { stringValue: opts.doctorUid } } : {}),
              },
            }),
    ],
    [
      ':commit',
      () => (opts.commitStatus === 409 ? ok({ error: { status: 'ALREADY_EXISTS' } }, 409) : ok({})),
    ],
    [':runQuery', () => ok([])],
  ]);
}

describe('POST /forms/contact', () => {
  it('verifies Turnstile, writes a legacy-compatible query and notifies the admin', async () => {
    const calls = happyFetch();
    const env = makeEnv();
    const { ctx, settle } = makeCtx();
    const res = await run(
      post('/forms/contact', valid, { 'idempotency-key': 'abcdefghijklmnop1234' }),
      env,
      ctx,
    );
    await settle();

    expect(res.status).toBe(201);
    expect(res.headers.get('access-control-allow-origin')).toBe('https://example.web.app');
    expect(await res.json()).toEqual({ id: 'abcdefghijklmnop1234' });

    const write = (commits(calls)[0].body as { writes: Record<string, any>[] }).writes[0];
    expect(write['update'].name).toMatch(/documents\/queries\/abcdefghijklmnop1234$/);
    expect(write['currentDocument']).toEqual({ exists: false });
    expect(write['update'].fields).toMatchObject({
      type: { stringValue: 'general' },
      patientName: { stringValue: 'Asha Patel' },
      patientEmail: { stringValue: 'asha@example.com' },
      status: { stringValue: 'pending' },
    });
    expect(write['updateTransforms']).toEqual([
      { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
    ]);
    // Gmail isn't configured in tests → ConsoleProvider; the daily counter still increments.
    expect([...env.CACHE.store.keys()].some((k) => k.startsWith('email:count:'))).toBe(true);
  });

  it('returns field errors without writing', async () => {
    const calls = happyFetch();
    const res = await run(
      post('/forms/contact', { ...valid, email: 'nope', message: '' }),
      makeEnv(),
      makeCtx().ctx,
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { details: Record<string, string> } };
    expect(Object.keys(body.error.details).sort()).toEqual(['email', 'message']);
    expect(commits(calls)).toHaveLength(0);
  });

  it('rejects a failed Turnstile check', async () => {
    const calls = happyFetch({ turnstile: false });
    const res = await run(post('/forms/contact', valid), makeEnv(), makeCtx().ctx);
    expect(res.status).toBe(403);
    expect(commits(calls)).toHaveLength(0);
  });

  it('silently accepts honeypot submissions without any network call', async () => {
    const calls = happyFetch();
    const res = await run(
      post('/forms/contact', { ...valid, website: 'spam.biz' }),
      makeEnv(),
      makeCtx().ctx,
    );
    expect(res.status).toBe(201);
    expect(calls).toHaveLength(0);
  });

  it('treats a retried idempotency key as success without notifying again', async () => {
    happyFetch({ commitStatus: 409 });
    const env = makeEnv();
    const { ctx, settle } = makeCtx();
    const res = await run(
      post('/forms/contact', valid, { 'idempotency-key': 'abcdefghijklmnop1234' }),
      env,
      ctx,
    );
    await settle();
    expect(res.status).toBe(201);
    expect(env.CACHE.store.size).toBe(0);
  });

  it('rejects non-JSON and oversized bodies', async () => {
    happyFetch();
    const text = new Request('https://api.test/forms/contact', { method: 'POST', body: 'x' });
    expect((await run(text, makeEnv(), makeCtx().ctx)).status).toBe(415);
    const big = await run(
      post('/forms/contact', { ...valid, message: 'x'.repeat(40_000) }),
      makeEnv(),
      makeCtx().ctx,
    );
    expect(big.status).toBe(413);
  });
});

describe('POST /forms/ask-doctor', () => {
  it('requires an existing doctor', async () => {
    happyFetch({ doctor: false });
    const res = await run(
      post('/forms/ask-doctor', { ...valid, doctorId: 'missing' }),
      makeEnv(),
      makeCtx().ctx,
    );
    expect(res.status).toBe(400);
  });

  it('stores the doctorId', async () => {
    const calls = happyFetch();
    const res = await run(
      post('/forms/ask-doctor', { ...valid, doctorId: 'd1' }),
      makeEnv(),
      makeCtx().ctx,
    );
    expect(res.status).toBe(201);
    const fields = (commits(calls)[0].body as { writes: Record<string, any>[] }).writes[0]['update']
      .fields;
    expect(fields).toMatchObject({
      type: { stringValue: 'doctor' },
      doctorId: { stringValue: 'd1' },
    });
    expect(fields['doctorUid']).toBeUndefined();
  });

  it('stores the linked doctor account so the doctor can read the question', async () => {
    const calls = happyFetch({ doctorUid: 'u-doc' });
    const res = await run(
      post('/forms/ask-doctor', { ...valid, doctorId: 'd1' }),
      makeEnv(),
      makeCtx().ctx,
    );
    expect(res.status).toBe(201);
    const fields = (commits(calls)[0].body as { writes: Record<string, any>[] }).writes[0]['update']
      .fields;
    expect(fields['doctorUid']).toEqual({ stringValue: 'u-doc' });
  });
});

describe('routing and CORS', () => {
  it('answers preflight only for allowed origins (incl. preview channels)', async () => {
    const pre = (origin: string) =>
      run(
        new Request('https://api.test/forms/contact', { method: 'OPTIONS', headers: { origin } }),
        makeEnv(),
        makeCtx().ctx,
      );
    expect((await pre('https://example.web.app')).status).toBe(204);
    expect((await pre('https://example--pr-12-ab12cd.web.app')).status).toBe(204);
    expect((await pre('https://evil.example')).status).toBe(403);
  });

  it('404 / 405', async () => {
    expect((await run(new Request('https://api.test/nope'), makeEnv(), makeCtx().ctx)).status).toBe(
      404,
    );
    expect(
      (await run(new Request('https://api.test/forms/contact'), makeEnv(), makeCtx().ctx)).status,
    ).toBe(405);
  });
});
