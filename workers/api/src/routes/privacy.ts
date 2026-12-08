import { requireCaller, type Caller } from '../auth';
import type { Env } from '../env';
import { Firestore, type FsDoc, type FsWrite } from '../firestore/client';
import { SERVER_TIME } from '../firestore/values';
import { forbidden, json, notFound, readJson } from '../http';
import { notify } from '../notify';
import type { Handler } from '../router';
import { Validator } from '../validate';

interface PatientDoc {
  name?: string;
  email?: string | null;
  accountUid?: string | null;
  ownerUid?: string | null;
  createdByDoctorUid?: string;
}

export interface ClaimCandidate {
  patientId: string;
  name: string;
  doctors: string[];
  visits: number;
  lastVisit: string | null;
}

const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
/** Firestore allows 500 writes per commit; stay well under. */
const CHUNK = 400;

/**
 * Walk-in records (PRD §6.4) a doctor created with this person's email and that
 * nobody has claimed. Matching needs a Google-verified email: phone numbers are
 * not verified on the free plan, so they are never used to match.
 */
async function candidates(db: Firestore, caller: Caller): Promise<FsDoc<PatientDoc>[]> {
  if (!caller.email || !caller.emailVerified) return [];
  const rows = await db.query<PatientDoc>('patients', {
    where: [['email', 'EQUAL', caller.email.toLowerCase()]],
    limit: 20,
  });
  return rows.filter((p) => !p.data.accountUid && !p.data.ownerUid && p.data.createdByDoctorUid);
}

/** `GET /privacy/claims`: records waiting to be linked to this account (names and doctors only). */
export const listClaims: Handler = async (c) => {
  const caller = await requireCaller(c.request, c.env);
  const db = new Firestore(c.env);
  const found = await candidates(db, caller);
  const out: ClaimCandidate[] = [];
  for (const p of found) {
    const visits = await db.query<{ doctorName?: string; date?: string }>('appointments', {
      where: [['patientId', 'EQUAL', p.id]],
      limit: 200,
    });
    out.push({
      patientId: p.id,
      name: p.data.name ?? 'Patient',
      doctors: [...new Set(visits.map((v) => v.data.doctorName).filter(Boolean) as string[])],
      visits: visits.length,
      lastVisit:
        visits
          .map((v) => v.data.date ?? '')
          .sort()
          .at(-1) || null,
    });
  }
  return json({ claims: out });
};

/**
 * `POST /privacy/claims/:id`: the person confirmed "these are mine". The record and
 * its appointments, prescriptions and reports are linked to the account.
 */
export const claim: Handler = async (c) => {
  const caller = await requireCaller(c.request, c.env);
  const id = c.params['id'];
  if (!id || !ID_RE.test(id)) throw notFound();
  const db = new Firestore(c.env);
  const match = (await candidates(db, caller)).find((p) => p.id === id);
  if (!match) throw forbidden('These records cannot be linked to your account.');

  const linked: FsWrite[] = [];
  for (const col of ['appointments', 'prescriptions', 'reports']) {
    const rows = await db.query<{ patientAccountUid?: string | null }>(col, {
      where: [['patientId', 'EQUAL', id]],
      limit: 1000,
    });
    for (const r of rows)
      if (!r.data.patientAccountUid)
        linked.push({
          op: 'update',
          path: r.path,
          data: { patientAccountUid: caller.uid },
        });
  }
  // The patient record goes last and is guarded, so a retry after a partial run
  // finds it unclaimed and finishes the job.
  const owner: FsWrite = {
    op: 'update',
    path: match.path,
    data: { accountUid: caller.uid, ownerUid: caller.uid, claimedAt: SERVER_TIME },
    ifUpdateTime: match.updateTime,
  };
  for (let i = 0; i < linked.length; i += CHUNK) await db.commit(linked.slice(i, i + CHUNK));
  await db.commit([owner]);
  await db.create(`auditLog/${crypto.randomUUID()}`, {
    actor: caller.uid,
    action: 'patient.claim',
    target: `patients/${id}`,
    detail: `${linked.length} linked`,
    at: SERVER_TIME,
  });
  return json({ patientId: id, linked: linked.length });
};

/**
 * `POST /privacy/deactivate` (PAT-7, DPDP Act): asks the clinic to close the
 * account. Medical records are kept as the law requires (decision Q13); the admin
 * is emailed and handles it by hand.
 */
export const requestDeactivation: Handler = async (c) => {
  const caller = await requireCaller(c.request, c.env);
  const v = new Validator(await readJson(c.request));
  const reason = v.text('reason', 'Reason', 0, 500, { optional: true }) || null;
  v.check();
  const db = new Firestore(c.env);
  await db.commit([
    {
      op: 'set',
      path: `privacyRequests/${caller.uid}`,
      data: {
        uid: caller.uid,
        email: caller.email,
        name: caller.name,
        type: 'deactivate',
        reason,
        status: 'open',
        createdAt: SERVER_TIME,
      },
    },
  ]);
  tellAdmin(c.env, c.ctx, caller, reason);
  return json({ ok: true });
};

function tellAdmin(env: Env, ctx: ExecutionContext, caller: Caller, reason: string | null): void {
  if (!env.ADMIN_NOTIFY_EMAIL) return;
  ctx.waitUntil(
    notify(env, {
      email: env.ADMIN_NOTIFY_EMAIL,
      type: 'privacy.deactivate',
      title: 'Account deactivation request',
      body:
        `${caller.name ?? 'A patient'} (${caller.email ?? 'no email'}, uid ${caller.uid}) asked to deactivate their account.` +
        (reason ? `\n\nReason: ${reason}` : '') +
        '\n\nMedical records must be kept. Disable the sign-in in Firebase Authentication and reply to the patient.',
    }),
  );
}
