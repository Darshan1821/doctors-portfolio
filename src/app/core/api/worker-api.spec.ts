import { TestBed } from '@angular/core/testing';
import { AuthStore } from '../auth/auth.store';
import { APP_ENVIRONMENT, AppEnvironment } from '../config/app-environment';
import { ApiError, WorkerApi } from './worker-api';

function setup(workerApiUrl = 'https://api.test/', token: string | null = 'id-token') {
  TestBed.configureTestingModule({
    providers: [
      { provide: APP_ENVIRONMENT, useValue: { workerApiUrl } as AppEnvironment },
      { provide: AuthStore, useValue: { getIdToken: () => Promise.resolve(token) } },
    ],
  });
  return TestBed.inject(WorkerApi);
}

describe('WorkerApi', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is unconfigured without a URL', () => {
    expect(setup('').configured).toBe(false);
  });

  it('posts JSON with the ID token and idempotency key', async () => {
    const fetchMock = vi.fn(async () => Response.json({ id: 'q1' }, { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    const result = await setup().post(
      '/forms/contact',
      { a: 1 },
      { auth: true, idempotencyKey: 'k' },
    );
    expect(result).toEqual({ id: 'q1' });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.test/forms/contact');
    expect(init.headers).toMatchObject({
      authorization: 'Bearer id-token',
      'idempotency-key': 'k',
    });
  });

  it('maps Worker errors and network failures to ApiError', async () => {
    vi.stubGlobal('fetch', async () =>
      Response.json(
        { error: { code: 'invalid_request', message: 'Fix it', details: { email: 'bad' } } },
        { status: 400 },
      ),
    );
    const api = setup();
    await expect(api.post('/x', {})).rejects.toMatchObject({
      status: 400,
      message: 'Fix it',
      details: { email: 'bad' },
    });
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(api.post('/x', {})).rejects.toBeInstanceOf(ApiError);
  });

  it('refuses an authenticated call when signed out', async () => {
    await expect(setup(undefined, null).post('/x', {}, { auth: true })).rejects.toMatchObject({
      status: 401,
    });
  });
});
