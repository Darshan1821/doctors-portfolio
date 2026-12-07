/**
 * Grants or revokes the `admin` custom claim (PRD §4, P0).
 *
 * Production needs a service-account key
 * (Firebase console → Project settings → Service accounts → Generate new private key).
 * Keep it OUTSIDE the repo, e.g. ~/.config/firebase-keys/dr-shreya-patel.json:
 *   npm run set-admin -- --email owner@gmail.com --key ~/.config/firebase-keys/dr-shreya-patel.json
 * (or set GOOGLE_APPLICATION_CREDENTIALS instead of --key)
 * Revoke:
 *   npm run set-admin -- --email someone@gmail.com --key <path> --revoke
 * Against the local emulator:
 *   npm run set-admin -- --email test@example.com --emulator
 *
 * The user must sign out and back in (or wait up to an hour) for the new claim
 * to reach their ID token.
 */
import { parseArgs } from 'node:util';
import { getAuth } from 'firebase-admin/auth';
import { initAdminApp } from './lib/admin-app.mts';

const { values } = parseArgs({
  options: {
    email: { type: 'string' },
    key: { type: 'string' },
    revoke: { type: 'boolean', default: false },
    emulator: { type: 'boolean', default: false },
    project: { type: 'string', default: 'dr-shreya-patel' },
  },
});

const usage =
  'Usage: npm run set-admin -- --email <address> --key <service-account.json> [--revoke]\n' +
  '       npm run set-admin -- --email <address> --emulator';

function fail(message: string): never {
  console.error(`\n✖ ${message}\n\n${usage}\n`);
  process.exit(1);
}

if (!values.email) fail('Missing --email.');

initAdminApp({ key: values.key, emulator: values.emulator, project: values.project, fail });

const auth = getAuth();
let user;
try {
  user = await auth.getUserByEmail(values.email!);
} catch (err) {
  const code = (err as { code?: string }).code;
  if (code === 'auth/user-not-found') {
    fail(
      `No Firebase user with email ${values.email}. Sign in to the app once with that account first.`,
    );
  }
  throw err;
}

const claims: Record<string, unknown> = { ...(user.customClaims ?? {}) };
if (values.revoke) delete claims['admin'];
else claims['admin'] = true;

await auth.setCustomUserClaims(user.uid, claims);
console.log(
  `✔ ${values.revoke ? 'Revoked' : 'Granted'} admin for ${user.email} (uid ${user.uid}). Claims now:`,
  claims,
);
console.log('  Sign out and back in for the change to take effect.');
