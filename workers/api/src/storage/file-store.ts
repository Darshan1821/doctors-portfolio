import type { Env } from '../env';
import { DriveStore } from './drive';

/** Where private file bytes live (ADR-007). Access control happens before any call. */
export interface FileStore {
  /** Stores the bytes; returns the storage reference to keep in `files/{id}`. */
  put(file: { name: string; type: string; bytes: Uint8Array; appId: string }): Promise<string>;
  /** The bytes as a stream, or `null` if the object is gone. */
  get(ref: string): Promise<ReadableStream | null>;
  delete(ref: string): Promise<void>;
}

let override: FileStore | null = null;
/** Tests only. */
export function setFileStoreForTests(store: FileStore | null): void {
  override = store;
}

export function fileStore(env: Env): FileStore {
  return override ?? new DriveStore(env);
}
