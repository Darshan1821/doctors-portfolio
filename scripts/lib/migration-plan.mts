/**
 * Pure planning for the v3 data migration (PRD §8.3): given the current
 * documents, returns the writes to make. No I/O, so it can be dry-run and tested.
 *
 * Stage "additive" (safe before cutover): only ADDS fields/documents that the
 * legacy apps ignore. Nothing is deleted or renamed.
 */
import { slugify } from '../../src/app/data/slug.ts';

export interface Doc {
  id: string;
  data: Record<string, unknown>;
}

export interface Snapshot {
  doctors: Doc[];
  categories: Doc[];
  treatments: Doc[];
  blogs: Doc[];
  faqs: Doc[];
  feedback: Doc[];
  queries: Doc[];
  testimonials: Doc[];
}

export interface PlanOptions {
  /** Legacy doctor doc id → Firebase Auth uid (from `--doctor-uid legacyId=uid`). */
  doctorUids: Record<string, string>;
  /** Author for existing FAQs/blogs (the launch doctor's uid). */
  authorUid?: string;
}

export type PlannedWrite =
  | { kind: 'update'; path: string; data: Record<string, unknown>; why: string }
  | { kind: 'create'; path: string; data: Record<string, unknown>; why: string };

export function planMigration(s: Snapshot, opts: PlanOptions): PlannedWrite[] {
  const writes: PlannedWrite[] = [];

  // 1. Stored slugs (stable URLs even if a name is edited later).
  const addSlugs = (collection: string, docs: Doc[], label: (d: Doc) => string) => {
    const taken = new Set(
      docs.map((d) => d.data['slug']).filter((v): v is string => typeof v === 'string' && !!v),
    );
    for (const d of docs) {
      if (typeof d.data['slug'] === 'string' && d.data['slug']) continue;
      const base = slugify(label(d)) || d.id.toLowerCase();
      let slug = base;
      for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
      taken.add(slug);
      writes.push({
        kind: 'update',
        path: `${collection}/${d.id}`,
        data: { slug },
        why: `slug "${slug}"`,
      });
    }
  };
  addSlugs('treatment-categories', s.categories, (d) => String(d.data['name'] ?? ''));
  addSlugs('treatments', s.treatments, (d) => String(d.data['name'] ?? ''));
  addSlugs('blogs', s.blogs, (d) => String(d.data['title'] ?? ''));
  addSlugs(
    'doctors',
    s.doctors,
    (d) => `${String(d.data['firstName'] ?? '')} ${String(d.data['lastName'] ?? '')}`,
  );

  // 2. Doctor → Auth uid link (the doc id stays legacy until cutover).
  for (const d of s.doctors) {
    const uid = opts.doctorUids[d.id];
    if (uid && d.data['uid'] !== uid) {
      writes.push({
        kind: 'update',
        path: `doctors/${d.id}`,
        data: { uid },
        why: `link to auth uid ${uid}`,
      });
    }
  }

  // 3. "Ask the doctor" questions become visible to that doctor (rules: doctorUid == me()).
  for (const q of s.queries) {
    const legacy = q.data['doctorId'];
    const uid = typeof legacy === 'string' ? opts.doctorUids[legacy] : undefined;
    if (uid && q.data['doctorUid'] !== uid) {
      writes.push({
        kind: 'update',
        path: `queries/${q.id}`,
        data: { doctorUid: uid },
        why: 'doctorUid for doctor inbox',
      });
    }
  }

  // 4. FAQ/blog authorship for doctor-side editing.
  if (opts.authorUid) {
    for (const [collection, docs] of [
      ['faqs', s.faqs],
      ['blogs', s.blogs],
    ] as const) {
      for (const d of docs) {
        if (!d.data['authorUid']) {
          writes.push({
            kind: 'update',
            path: `${collection}/${d.id}`,
            data: { authorUid: opts.authorUid },
            why: 'authorUid',
          });
        }
      }
    }
  }

  // 5. Published legacy feedback → PII-free testimonials (same id, so re-runs skip it).
  const existing = new Set(s.testimonials.map((t) => t.id));
  for (const f of s.feedback) {
    if (f.data['status'] !== true || existing.has(f.id)) continue;
    const rating = Number(f.data['ratings']);
    const text = String(f.data['details'] ?? '').trim();
    if (!text || !(rating >= 1 && rating <= 5)) continue;
    const legacyDoctor = typeof f.data['doctorId'] === 'string' ? f.data['doctorId'] : undefined;
    writes.push({
      kind: 'create',
      path: `testimonials/${f.id}`,
      data: {
        displayName: displayName(String(f.data['patientName'] ?? '')),
        ratings: Math.round(rating),
        details: text.slice(0, 1000),
        doctorName: f.data['doctorName'] ?? null,
        clinicName: f.data['clinicName'] ?? null,
        doctorUid: (legacyDoctor && opts.doctorUids[legacyDoctor]) || null,
        legacyDoctorId: legacyDoctor ?? null,
        sourceFeedbackId: f.id,
        publishedAt: f.data['createdAt'] ?? null,
        published: true,
      },
      why: 'testimonial from published feedback',
    });
  }
  return writes;
}

/** "Asha Rameshbhai Patel" → "Asha P." (no full names or contact details in public). */
export function displayName(full: string): string {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'A patient';
  const first = parts[0][0].toUpperCase() + parts[0].slice(1);
  return parts.length > 1 ? `${first} ${parts[parts.length - 1][0].toUpperCase()}.` : first;
}
