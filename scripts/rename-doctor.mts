/**
 * Renames a doctor (last name) and moves their stored URL slug to match.
 * Dry-run by default; the legacy apps read the same `lastName`, so they show the
 * new name too.
 *
 *   npm run rename-doctor -- --key ~/.config/firebase-keys/dr-shreya-patel.json \
 *       --id MvOGfleCmEC6QfHIis9H --last-name Patel          # preview (read-only)
 *   npm run rename-doctor -- ... --apply                     # write
 *
 * The old slug is kept in `previousSlugs`, so `/doctors/<old-slug>` redirects.
 */
import { parseArgs } from 'node:util';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { slugify } from '../src/app/data/slug.ts';
import { initAdminApp } from './lib/admin-app.mts';

const { values } = parseArgs({
  options: {
    key: { type: 'string' },
    emulator: { type: 'boolean', default: false },
    project: { type: 'string', default: 'dr-shreya-patel' },
    id: { type: 'string' },
    'last-name': { type: 'string' },
    apply: { type: 'boolean', default: false },
  },
});

function fail(message: string): never {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

const id = values.id ?? fail('--id <doctor document id> is required');
const lastName = values['last-name']?.trim() || fail('--last-name <new last name> is required');

initAdminApp({ key: values.key, emulator: values.emulator, project: values.project, fail });
const db = getFirestore();

const ref = db.doc(`doctors/${id}`);
const snap = await ref.get();
if (!snap.exists) fail(`doctors/${id} not found`);
const data = snap.data()!;

const firstName = String(data['firstName'] ?? '');
const oldSlug = typeof data['slug'] === 'string' ? data['slug'] : undefined;
const others = (await db.collection('doctors').get()).docs.filter((d) => d.id !== id);
const taken = new Set(others.map((d) => d.data()['slug']).filter(Boolean));
const base = slugify(`${firstName} ${lastName}`);
let slug = base;
for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;

console.log(`\n${values.apply ? 'APPLYING' : 'DRY RUN'}: doctors/${id}`);
console.log(`  lastName  ${JSON.stringify(data['lastName'])} → ${JSON.stringify(lastName)}`);
console.log(`  slug      ${JSON.stringify(oldSlug)} → ${JSON.stringify(slug)}`);
if (oldSlug && oldSlug !== slug) console.log(`  previousSlugs += ${JSON.stringify(oldSlug)}`);

if (data['lastName'] === lastName && oldSlug === slug) {
  console.log('\nAlready up to date. Nothing to do.\n');
  process.exit(0);
}
if (!values.apply) {
  console.log('\nNothing was written. Re-run with --apply to make this change.\n');
  process.exit(0);
}

await ref.update({
  lastName,
  slug,
  ...(oldSlug && oldSlug !== slug ? { previousSlugs: FieldValue.arrayUnion(oldSlug) } : {}),
});
console.log('\n✔ Done. Rebuild/redeploy the site so prerendered pages pick up the new name.\n');
