/**
 * Firestore backup to local files (P10 runbook). Spark has no managed export,
 * so this reads every document with the Admin SDK and writes one JSON-lines
 * file per collection path. Each document read counts against the daily free
 * quota (50,000 reads): the script counts first and asks for --yes.
 *
 *   npm run backup -- --key ~/.config/firebase-keys/dr-shreya-patel.json [--out ~/clinic-backups] [--yes]
 *   npm run backup -- --emulator --yes
 *
 * Output: <out>/<yyyy-mm-dd-hhmm>/<collection path with __ for />.jsonl, plus
 * manifest.json. Timestamps become {"__time": ISO}, references {"__ref": path}.
 * Keep backups outside the repo (they hold medical data); copy them to the
 * clinic's Google Drive.
 */
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { DocumentReference, GeoPoint, Timestamp, getFirestore } from 'firebase-admin/firestore';
import { initAdminApp } from './lib/admin-app.mts';

const { values } = parseArgs({
  options: {
    key: { type: 'string' },
    out: { type: 'string', default: '~/clinic-backups' },
    yes: { type: 'boolean', default: false },
    emulator: { type: 'boolean', default: false },
    project: { type: 'string', default: 'dr-shreya-patel' },
  },
});

function fail(message: string): never {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

initAdminApp({ key: values.key, emulator: values.emulator, project: values.project, fail });
const db = getFirestore();

const outRoot = resolve(values.out!.replace(/^~(?=\/|$)/, homedir()));
if (outRoot.startsWith(process.cwd())) fail('Choose an --out folder outside the repo.');

function plain(v: unknown): unknown {
  if (v instanceof Timestamp) return { __time: v.toDate().toISOString() };
  if (v instanceof DocumentReference) return { __ref: v.path };
  if (v instanceof GeoPoint) return { __geo: [v.latitude, v.longitude] };
  if (Array.isArray(v)) return v.map(plain);
  if (v && typeof v === 'object')
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]));
  return v;
}

/**
 * Sub-collections the app uses (read with one collection-group query each, so
 * no extra reads to discover them). Add new ones here.
 */
const SUBCOLLECTIONS = ['events', 'holidays', 'private', 'schedules', 'items'];

const top = await db.listCollections();
let estimate = 0;
for (const c of top) estimate += (await c.count().get()).data().count;
console.log(
  `About ${estimate} documents in ${top.length} top-level collections ` +
    '(sub-collections such as notifications and appointment history add more).',
);
if (!values.yes) {
  console.log('Each document is one read from the daily free quota. Re-run with --yes to back up.');
  process.exit(0);
}

const stamp = new Date().toISOString().slice(0, 19).replace('T', '-').replace(/:/g, '');
const dir = join(outRoot, stamp);
if (existsSync(dir)) fail(`${dir} already exists.`);
mkdirSync(dir, { recursive: true });
const counts: Record<string, number> = {};

function save(collectionPath: string, docs: FirebaseFirestore.QueryDocumentSnapshot[]) {
  if (!docs.length) return;
  const file = join(dir, `${collectionPath.replace(/\//g, '__')}.jsonl`);
  for (const d of docs)
    appendFileSync(file, JSON.stringify({ path: d.ref.path, data: plain(d.data()) }) + '\n');
  counts[collectionPath] = (counts[collectionPath] ?? 0) + docs.length;
}

for (const c of top) save(c.path, (await c.get()).docs);
for (const name of SUBCOLLECTIONS) {
  const byParent = new Map<string, FirebaseFirestore.QueryDocumentSnapshot[]>();
  for (const d of (await db.collectionGroup(name).get()).docs) {
    const parent = d.ref.parent.path;
    byParent.set(parent, [...(byParent.get(parent) ?? []), d]);
  }
  for (const [parent, docs] of byParent) save(parent, docs);
}

const total = Object.values(counts).reduce((a, b) => a + b, 0);
writeFileSync(
  join(dir, 'manifest.json'),
  JSON.stringify(
    { project: values.emulator ? 'emulator' : values.project, at: new Date(), total, counts },
    null,
    2,
  ),
);
console.log(`✔ ${total} documents from ${Object.keys(counts).length} collections → ${dir}`);
