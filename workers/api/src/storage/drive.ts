import type { Env } from '../env';
import { clinicGoogleToken } from '../google/access-token';
import type { FileStore } from './file-store';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER_NAME = 'Clinic private files (managed by the app, do not share)';
const FOLDER_KV = 'drive:folderId';

/**
 * Private files in the clinic's own Google Drive (ADR-007). The `drive.file`
 * scope only reaches files this app created, so the token cannot read the rest
 * of the clinic's Drive. Files are never shared; every read goes through the Worker.
 */
export class DriveStore implements FileStore {
  constructor(private readonly env: Env) {}

  async put(file: {
    name: string;
    type: string;
    bytes: Uint8Array;
    appId: string;
  }): Promise<string> {
    const boundary = `b${crypto.randomUUID().replace(/-/g, '')}`;
    const metadata = {
      name: `${file.appId}-${file.name}`,
      mimeType: file.type,
      parents: [await this.folderId()],
      appProperties: { appFileId: file.appId },
    };
    const head = new TextEncoder().encode(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
        `--${boundary}\r\nContent-Type: ${file.type}\r\n\r\n`,
    );
    const tail = new TextEncoder().encode(`\r\n--${boundary}--`);
    const body = new Uint8Array(head.byteLength + file.bytes.byteLength + tail.byteLength);
    body.set(head, 0);
    body.set(file.bytes, head.byteLength);
    body.set(tail, head.byteLength + file.bytes.byteLength);

    const res = await this.call(`${UPLOAD}?uploadType=multipart&fields=id`, {
      method: 'POST',
      headers: { 'content-type': `multipart/related; boundary=${boundary}` },
      body,
    });
    const { id } = (await res.json()) as { id: string };
    return id;
  }

  async get(ref: string): Promise<ReadableStream | null> {
    const res = await this.call(`${API}/files/${encodeURIComponent(ref)}?alt=media`, {}, [404]);
    return res.status === 404 ? null : res.body;
  }

  async delete(ref: string): Promise<void> {
    await this.call(`${API}/files/${encodeURIComponent(ref)}`, { method: 'DELETE' }, [404]);
  }

  /** The configured folder, else the one this app created earlier, else a new one (cached in KV). */
  private async folderId(): Promise<string> {
    if (this.env.DRIVE_FOLDER_ID) return this.env.DRIVE_FOLDER_ID;
    const cached = await this.env.CACHE.get(FOLDER_KV);
    if (cached) return cached;

    const q = `name = '${FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    const found = (await (
      await this.call(`${API}/files?q=${encodeURIComponent(q)}&fields=files(id)`, {})
    ).json()) as {
      files?: { id: string }[];
    };
    let id = found.files?.[0]?.id;
    if (!id) {
      const created = await this.call(`${API}/files?fields=id`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }),
      });
      id = ((await created.json()) as { id: string }).id;
    }
    await this.env.CACHE.put(FOLDER_KV, id);
    return id;
  }

  private async call(url: string, init: RequestInit, allow: number[] = []): Promise<Response> {
    const res = await fetch(url, {
      ...init,
      headers: {
        ...(init.headers as Record<string, string>),
        authorization: `Bearer ${await clinicGoogleToken(this.env)}`,
      },
    });
    if (!res.ok && !allow.includes(res.status)) {
      throw new Error(
        `Google Drive ${init.method ?? 'GET'} failed (${res.status}): ${(await res.text()).slice(0, 200)}`,
      );
    }
    return res;
  }
}
