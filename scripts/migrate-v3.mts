/**
 * v3 data migration, stage "additive" (PRD §8.3, P4). Safe before cutover:
 * it only ADDS fields/documents the legacy apps ignore. Dry-run by default.
 *
 *   # preview against production (read-only):
 *   npm run migrate -- --key ~/.config/firebase-keys/dr-shreya-patel.json \
 *       --doctor-uid MvOGfleCmEC6QfHIis9H=<auth uid> --author-uid <auth uid>
 *   # then apply (needs the owner's go-ahead):
 *   npm run migrate -- ... --apply
 *   # local emulator:
 *   npm run migrate -- --emulator [--apply]
 *
 * The doctor's auth uid exists once they have signed in with Google at least once.
 */
import { parseArgs } from 'node:util';
import { FieldValue, getFirestore, type Firestore } from 'firebase-admin/firestore';
import { initAdminApp } from './lib/admin-app.mts';
import { planMigration, type Doc, type Snapshot } from './lib/migration-plan.mts';

const { values } = parseArgs({
  options: {
    key: { type: 'string' },
    emulator: { type: 'boolean', default: false },
    project: { type: 'string', default: 'dr-shreya-patel' },
    apply: { type: 'boolean', default: false },
    'doctor-uid': { type: 'string', multiple: true, default: [] },
    'author-uid': { type: 'string' },
  },
});

function fail(message: string): never {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

const doctorUids: Record<string, string> = {};
for (const pair of values['doctor-uid'] ?? []) {
  const [legacy, uid] = pair.split('=');
  if (!legacy || !uid) fail(`--doctor-uid expects legacyId=uid, got "${pair}"`);
  doctorUids[legacy] = uid;
}

initAdminApp({ key: values.key, emulator: values.emulator, project: values.project, fail });
const db = getFirestore();

async function all(db: Firestore, path: string): Promise<Doc[]> {
  const snap = await db.collection(path).get();
  return snap.docs.map((d) => ({ id: d.id, data: d.data() }));
}

const snapshot: Snapshot = {
  doctors: await all(db, 'doctors'),
  categories: await all(db, 'treatment-categories'),
  treatments: await all(db, 'treatments'),
  blogs: await all(db, 'blogs'),
  faqs: await all(db, 'faqs'),
  feedback: await all(db, 'feedback'),
  queries: await all(db, 'queries'),
  testimonials: await all(db, 'testimonials'),
};

const plan = planMigration(snapshot, { doctorUids, authorUid: values['author-uid'] });
console.log(`\n${values.apply ? 'APPLYING' : 'DRY RUN'}: ${plan.length} write(s)\n`);
for (const w of plan) console.log(`  ${w.kind.padEnd(6)} ${w.path.padEnd(48)} ${w.why}`);

if (!values.apply) {
  console.log('\nNothing was written. Re-run with --apply to make these changes.\n');
  process.exit(0);
}

// Batches of ≤ 500; `update` merges only the listed fields, `create` fails if the doc exists.
for (let i = 0; i < plan.length; i += 400) {
  const batch = db.batch();
  for (const w of plan.slice(i, i + 400)) {
    const ref = db.doc(w.path);
    if (w.kind === 'create')
      batch.create(ref, { ...w.data, migratedAt: FieldValue.serverTimestamp() });
    else batch.update(ref, w.data);
  }
  await batch.commit();
}
console.log(
  `\n✔ Applied ${plan.length} write(s). Re-running is safe: it plans only what is still missing.\n`,
);
