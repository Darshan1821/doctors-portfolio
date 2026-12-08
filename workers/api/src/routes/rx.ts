import { ageSex, viewerUid } from '../../../../src/app/data/clinical/types';
import {
  VERIFY_CODE_RE,
  canFinalize,
  cleanContent,
  defaultTemplate,
  newVerifyCode,
  normaliseTemplate,
  type LetterheadSource,
  type Prescription,
  type RxTemplate,
  type RxVerification,
} from '../../../../src/app/data/clinical/rx';
import { requireCaller } from '../auth';
import { commitOrConflict, conflict } from '../booking/engine';
import { Firestore, type FsWrite } from '../firestore/client';
import { SERVER_TIME } from '../firestore/values';
import { badRequest, json, notFound } from '../http';
import { notify } from '../notify';
import type { Handler } from '../router';

type StoredRx = Omit<Prescription, 'id'>;

const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

/**
 * `POST /rx/:id/finalize` (DOC-25): freezes a draft. The Worker fills the patient
 * fields from the patient record (a draft's copy is the doctor's and could be wrong),
 * snapshots the letterhead, issues a verify code and, for an amendment, marks the
 * earlier prescription as replaced, all in one commit.
 */
export const finalize: Handler = async (c) => {
  const caller = await requireCaller(c.request, c.env, 'doctor');
  const id = c.params['id'];
  if (!ID_RE.test(id)) throw notFound();
  const db = new Firestore(c.env);
  const doc = await db.get<StoredRx>(`prescriptions/${id}`);
  if (!doc || doc.data.doctorUid !== caller.uid) throw notFound();
  const rx = doc.data;
  if (rx.status !== 'draft') throw conflict('This prescription is already issued.', 'wrong_status');

  const content = cleanContent(rx.content);
  if (!canFinalize(content))
    throw badRequest('Add a diagnosis, a medicine or a therapy before issuing.');

  const [patient, link, doctor] = await Promise.all([
    db.get<Record<string, unknown>>(`patients/${rx.patientId}`),
    db.get(`careLinks/${caller.uid}_${rx.patientId}`),
    db.get<LetterheadSource['doctor'] & { uid?: string }>(`doctors/${rx.doctorId}`),
  ]);
  if (!patient || !link) throw notFound('This patient is not linked to you.');
  if (!doctor || (rx.doctorId !== caller.uid && doctor.data.uid !== caller.uid))
    throw badRequest('Your doctor profile could not be found.');

  const layout = await letterhead(db, caller.uid, rx.location, doctor.data);
  const writes: FsWrite[] = [];
  let version = 1;
  if (rx.supersedes) {
    const prev = await db.get<StoredRx>(`prescriptions/${rx.supersedes}`);
    if (
      !prev ||
      prev.data.doctorUid !== caller.uid ||
      prev.data.patientId !== rx.patientId ||
      prev.data.status !== 'final'
    )
      throw badRequest('The prescription being amended was not found.');
    if (prev.data.supersededBy)
      throw conflict('That prescription has already been amended.', 'already_amended');
    version = (prev.data.version ?? 1) + 1;
    writes.push({
      op: 'update',
      path: prev.path,
      data: { supersededBy: id, updatedAt: SERVER_TIME },
      ifUpdateTime: prev.updateTime,
    });
  }

  const verifyCode = await uniqueCode(db);
  const p = patient.data;
  writes.unshift({
    op: 'update',
    path: doc.path,
    data: {
      status: 'final',
      content,
      version,
      verifyCode,
      layout,
      patientAccountUid: viewerUid(p as Parameters<typeof viewerUid>[0]),
      patientName: (p['name'] as string) ?? rx.patientName,
      patientAgeSex: ageSex(p as Parameters<typeof ageSex>[0]),
      finalizedAt: SERVER_TIME,
      updatedAt: SERVER_TIME,
    },
    ifUpdateTime: doc.updateTime,
  });
  await commitOrConflict(db, writes);

  const accountUid = viewerUid(p as Parameters<typeof viewerUid>[0]);
  if (accountUid)
    c.ctx.waitUntil(
      notify(c.env, {
        uid: accountUid,
        email: (p['email'] as string | null) ?? undefined,
        type: 'rx.issued',
        title: `Prescription from ${rx.doctorName}`,
        body:
          version > 1
            ? 'An updated prescription is ready to view and print.'
            : 'Your prescription is ready to view and print.',
        link: `/patient/records/rx/${id}`,
      }),
    );
  return json({ id, verifyCode, version });
};

/**
 * `GET /rx/verify/:code` (public, HERO-11): whether a printed prescription is
 * genuine and current. Never returns clinical content or the patient's name.
 */
export const verify: Handler = async (c) => {
  const code = (c.params['code'] ?? '').toUpperCase();
  if (!VERIFY_CODE_RE.test(code)) throw notFound('No prescription has this code.');
  const db = new Firestore(c.env);
  const [doc] = await db.query<StoredRx>('prescriptions', {
    where: [['verifyCode', 'EQUAL', code]],
    limit: 1,
  });
  if (!doc || doc.data.status !== 'final') throw notFound('No prescription has this code.');
  const rx = doc.data;
  const h = rx.layout?.header;
  const body: RxVerification = {
    valid: !rx.supersededBy,
    replaced: !!rx.supersededBy,
    doctorName: h?.doctorName || rx.doctorName,
    qualifications: h?.qualifications ?? '',
    registration: h?.registration ?? '',
    clinicName: h?.clinicName || rx.locationName,
    date: rx.date,
    version: rx.version ?? 1,
    patientInitials: initials(rx.patientName),
  };
  return json(body, 200, { 'cache-control': 'public, max-age=300' });
};

/** The doctor's saved template for the place, else one built from profile + clinic. */
async function letterhead(
  db: Firestore,
  uid: string,
  location: string,
  doctor: LetterheadSource['doctor'],
): Promise<RxTemplate> {
  const [saved, clinic] = await Promise.all([
    db.get<RxTemplate>(`prescriptionTemplates/${uid}_${location}`),
    location === 'online'
      ? null
      : db.get<NonNullable<LetterheadSource['clinic']>>(`clinics/${location}`),
  ]);
  const base = defaultTemplate({ doctor, clinic: clinic?.data ?? null });
  return normaliseTemplate(saved?.data, base);
}

async function uniqueCode(db: Firestore): Promise<string> {
  for (let i = 0; i < 3; i++) {
    const code = newVerifyCode((n) => crypto.getRandomValues(new Uint8Array(n)));
    const taken = await db.query('prescriptions', {
      where: [['verifyCode', 'EQUAL', code]],
      limit: 1,
    });
    if (!taken.length) return code;
  }
  throw new Error('Could not issue a verify code.');
}

/** "Priya Shah" → "P. S." */
function initials(name: string | undefined): string {
  return (name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => `${w[0].toUpperCase()}.`)
    .join(' ');
}
