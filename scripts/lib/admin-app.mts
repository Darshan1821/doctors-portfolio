/**
 * Shared Firebase Admin initialisation for local scripts (set-admin, migrate-v3).
 * Production needs a service-account key kept OUTSIDE the repo; `--emulator`
 * targets the local emulators instead.
 */
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { applicationDefault, cert, initializeApp, type App } from 'firebase-admin/app';

export const EMULATOR_PROJECT = 'demo-doctors-portfolio';

export interface AdminAppOptions {
  key?: string;
  emulator?: boolean;
  project: string;
  fail: (message: string) => never;
}

export function initAdminApp({ key, emulator, project, fail }: AdminAppOptions): App {
  if (emulator) {
    process.env['FIREBASE_AUTH_EMULATOR_HOST'] ??= '127.0.0.1:9099';
    process.env['FIRESTORE_EMULATOR_HOST'] ??= '127.0.0.1:8080';
    return initializeApp({ projectId: process.env['GCLOUD_PROJECT'] ?? EMULATOR_PROJECT });
  }
  const keyPath = key ?? process.env['GOOGLE_APPLICATION_CREDENTIALS'];
  if (!keyPath) {
    fail(
      'No service-account key given.\n' +
        '  1. Firebase console → Project settings → Service accounts → "Generate new private key".\n' +
        '  2. Save it outside this repo, e.g. ~/.config/firebase-keys/dr-shreya-patel.json\n' +
        '  3. Re-run with --key <that path>.',
    );
  }
  const path = resolve(keyPath.replace(/^~(?=\/)/, homedir()));
  if (!existsSync(path)) fail(`Key file not found: ${path}`);
  if (path.startsWith(process.cwd())) {
    console.warn(
      '⚠ The key file is inside the repo. Move it outside so it can never be committed.',
    );
  }
  const json = JSON.parse(readFileSync(path, 'utf8')) as { project_id?: string };
  if (json.project_id && json.project_id !== project) {
    fail(`Key belongs to project "${json.project_id}", expected "${project}".`);
  }
  return initializeApp({ credential: key ? cert(path) : applicationDefault(), projectId: project });
}
