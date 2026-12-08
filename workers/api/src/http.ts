import type { Env } from './env';
import { FirestoreError } from './firestore/client';

/** An error whose message is safe to show to the caller. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: Record<string, string>,
  ) {
    super(message);
  }
}

export const badRequest = (message: string, details?: Record<string, string>) =>
  new HttpError(400, 'invalid_request', message, details);
export const unauthorized = (message = 'Sign in to continue.') =>
  new HttpError(401, 'unauthenticated', message);
export const forbidden = (message = 'You do not have access to this.') =>
  new HttpError(403, 'forbidden', message);
export const notFound = (message = 'Not found.') => new HttpError(404, 'not_found', message);

export function json(body: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...headers,
    },
  });
}

export function errorResponse(err: unknown): Response {
  if (err instanceof HttpError) {
    return json(
      { error: { code: err.code, message: err.message, details: err.details } },
      err.status,
    );
  }
  if (err instanceof FirestoreError && err.quotaExceeded) {
    console.error('Firestore quota exceeded', err.message);
    return json(
      {
        error: {
          code: 'busy',
          message: 'The clinic system is busy right now. Please try again in a few hours.',
        },
      },
      503,
      { 'retry-after': '3600' },
    );
  }
  console.error('Unhandled error', err);
  return json(
    { error: { code: 'internal', message: 'Something went wrong. Please try again.' } },
    500,
  );
}

const MAX_JSON_BYTES = 32 * 1024;

/** Parses a JSON object body, rejecting oversized or non-object payloads. */
export async function readJson(
  request: Request,
  maxBytes = MAX_JSON_BYTES,
): Promise<Record<string, unknown>> {
  if (!request.headers.get('content-type')?.includes('application/json')) {
    throw new HttpError(415, 'unsupported_media_type', 'Expected application/json.');
  }
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > maxBytes) throw new HttpError(413, 'too_large', 'Request body is too large.');
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    throw new HttpError(413, 'too_large', 'Request body is too large.');
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw badRequest('Body is not valid JSON.');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body))
    throw badRequest('Body must be a JSON object.');
  return body as Record<string, unknown>;
}

export function isAllowedOrigin(origin: string, env: Env): boolean {
  const list = env.ALLOWED_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (list.includes(origin)) return true;
  return !!env.ALLOWED_ORIGIN_PATTERN && new RegExp(env.ALLOWED_ORIGIN_PATTERN).test(origin);
}

/** Adds CORS headers for allowed origins. Disallowed origins get no CORS headers, so browsers block them. */
export function withCors(response: Response, request: Request, env: Env): Response {
  const origin = request.headers.get('origin');
  if (!origin || !isAllowedOrigin(origin, env)) return response;
  const res = new Response(response.body, response);
  res.headers.set('access-control-allow-origin', origin);
  res.headers.append('vary', 'Origin');
  res.headers.set('access-control-expose-headers', 'content-disposition');
  return res;
}

export function preflight(request: Request, env: Env): Response {
  const origin = request.headers.get('origin');
  if (!origin || !isAllowedOrigin(origin, env)) return new Response(null, { status: 403 });
  return new Response(null, {
    status: 204,
    headers: {
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'authorization, content-type, idempotency-key, x-file-name',
      'access-control-max-age': '86400',
      vary: 'Origin',
    },
  });
}
