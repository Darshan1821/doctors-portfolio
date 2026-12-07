import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearTokenCache } from '../src/google/access-token';
import { DriveStore } from '../src/storage/drive';
import { makeEnv, ok, stubFetch } from './fakes';

afterEach(() => {
  vi.unstubAllGlobals();
  clearTokenCache();
});

const env = () =>
  makeEnv({ GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'cs', GOOGLE_REFRESH_TOKEN: 'rt' });

function drive(opts: { existingFolder?: boolean; missing?: boolean } = {}) {
  return stubFetch([
    ['oauth2.googleapis.com/token', () => ok({ access_token: 'clinic-at', expires_in: 3600 })],
    ['upload/drive/v3/files', () => ok({ id: 'drive-file-1' })],
    ['/drive/v3/files?q=', () => ok({ files: opts.existingFolder ? [{ id: 'old-folder' }] : [] })],
    ['/drive/v3/files?fields=id', () => ok({ id: 'new-folder' })],
    [
      'alt=media',
      () => (opts.missing ? new Response('', { status: 404 }) : new Response('%PDF-data')),
    ],
    ['/drive/v3/files/', () => new Response(null, { status: 204 })],
  ]);
}

describe('DriveStore', () => {
  it('creates the private folder once, then uploads multipart into it', async () => {
    const calls = drive();
    const e = env();
    const store = new DriveStore(e);
    const bytes = new TextEncoder().encode('%PDF-1.7');
    expect(await store.put({ name: 'lab.pdf', type: 'application/pdf', bytes, appId: 'f1' })).toBe(
      'drive-file-1',
    );
    await store.put({ name: 'b.pdf', type: 'application/pdf', bytes, appId: 'f2' });

    expect(
      calls.filter((c) => c.url.includes('fields=id') && !c.url.includes('upload')),
    ).toHaveLength(1);
    expect(e.CACHE.store.get('drive:folderId')).toBe('new-folder');

    const upload = calls.find((c) => c.url.includes('uploadType=multipart'))!;
    expect(upload.headers.get('authorization')).toBe('Bearer clinic-at');
    expect(upload.headers.get('content-type')).toMatch(/^multipart\/related; boundary=/);
    const text = new TextDecoder().decode(upload.body as Uint8Array);
    expect(text).toContain('"parents":["new-folder"]');
    expect(text).toContain('"appProperties":{"appFileId":"f1"}');
    expect(text).toContain('%PDF-1.7');
  });

  it('reuses a folder the app created earlier', async () => {
    const calls = drive({ existingFolder: true });
    await new DriveStore(env()).put({
      name: 'a',
      type: 'image/png',
      bytes: new Uint8Array([1]),
      appId: 'x',
    });
    expect(calls.some((c) => c.url.endsWith('/drive/v3/files?fields=id'))).toBe(false);
  });

  it('streams a file, and returns null when it was removed from Drive', async () => {
    drive();
    const body = await new DriveStore(env()).get('drive-file-1');
    expect(await new Response(body).text()).toBe('%PDF-data');
    vi.unstubAllGlobals();
    drive({ missing: true });
    expect(await new DriveStore(env()).get('gone')).toBeNull();
  });
});
