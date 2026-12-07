import { Service, inject } from '@angular/core';
import { APP_ENVIRONMENT } from '../config/app-environment';
import { AuthStore } from '../auth/auth.store';

/** Error returned by the Worker (`{ error: { code, message, details } }`). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: Record<string, string> = {},
  ) {
    super(message);
  }
}

export interface ApiOptions {
  /** Send the signed-in user's Firebase ID token. */
  auth?: boolean;
  /** Makes retries safe: the Worker stores at most one record per key. */
  idempotencyKey?: string;
}

/** The only client of the Cloudflare Worker (PRD §8.2, ADR-004). */
@Service()
export class WorkerApi {
  private readonly baseUrl = inject(APP_ENVIRONMENT).workerApiUrl.replace(/\/$/, '');
  private readonly auth = inject(AuthStore);

  /** False until the Worker URL is configured (then callers use their pre-Worker fallback). */
  readonly configured = this.baseUrl !== '';

  async post<T>(path: string, body: unknown, options: ApiOptions = {}): Promise<T> {
    return this.request<T>('POST', path, body, options);
  }

  /** Authenticated read (e.g. admin user list). */
  async get<T>(path: string, options: Omit<ApiOptions, 'idempotencyKey'> = {}): Promise<T> {
    return this.request<T>('GET', path, undefined, options);
  }

  /** Authenticated raw upload (`POST /files`): the file is the body, its name a header. */
  async upload<T>(path: string, file: File): Promise<T> {
    const token = await this.auth.getIdToken();
    if (!token) throw new ApiError(401, 'unauthenticated', 'Sign in to continue.');
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': file.type || 'application/octet-stream',
        'x-file-name': encodeURIComponent(file.name).slice(0, 200),
      },
      body: file,
    }).catch(() => {
      throw new ApiError(0, 'network', 'You appear to be offline. Please try again.');
    });
    const payload = (await res.json().catch(() => ({}))) as {
      error?: { code?: string; message?: string; details?: Record<string, string> };
    };
    if (!res.ok) {
      const e = payload.error ?? {};
      throw new ApiError(res.status, e.code ?? 'unknown', e.message ?? 'Upload failed.', e.details);
    }
    return payload as T;
  }

  /** Authenticated file download (private files streamed from the clinic Drive). */
  async blob(path: string): Promise<Blob> {
    const token = await this.auth.getIdToken();
    if (!token) throw new ApiError(401, 'unauthenticated', 'Sign in to continue.');
    const res = await fetch(`${this.baseUrl}${path}`, {
      headers: { authorization: `Bearer ${token}` },
    }).catch(() => {
      throw new ApiError(0, 'network', 'You appear to be offline. Please try again.');
    });
    if (!res.ok) {
      const e = (
        (await res.json().catch(() => ({}))) as { error?: { code?: string; message?: string } }
      ).error;
      throw new ApiError(
        res.status,
        e?.code ?? 'unknown',
        e?.message ?? 'Could not open the file.',
      );
    }
    return res.blob();
  }

  private async request<T>(
    method: 'GET' | 'POST',
    path: string,
    body: unknown,
    options: ApiOptions,
  ): Promise<T> {
    const headers: Record<string, string> = {};
    if (method === 'POST') headers['content-type'] = 'application/json';
    if (options.idempotencyKey) headers['idempotency-key'] = options.idempotencyKey;
    if (options.auth) {
      const token = await this.auth.getIdToken();
      if (!token) throw new ApiError(401, 'unauthenticated', 'Sign in to continue.');
      headers['authorization'] = `Bearer ${token}`;
    }
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: method === 'POST' ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new ApiError(
        0,
        'network',
        'You appear to be offline. Please check your connection and try again.',
      );
    }
    const payload = (await res.json().catch(() => ({}))) as {
      error?: { code?: string; message?: string; details?: Record<string, string> };
    };
    if (!res.ok) {
      const e = payload.error ?? {};
      throw new ApiError(
        res.status,
        e.code ?? 'unknown',
        e.message ?? 'Something went wrong.',
        e.details,
      );
    }
    return payload as T;
  }
}
