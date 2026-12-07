import {
  BOOKING_DEFAULTS,
  type Appointment,
  type AppointmentStatus,
  type BookingSettings,
} from '../../../../src/app/data/booking/types';
import {
  istParts,
  lockBlocks,
  lockId,
  type LeaveLike,
  type LockLike,
  type ScheduleLike,
  type SlotQuery,
} from '../../../../src/app/data/booking/slots';
import type { Caller } from '../auth';
import type { Env } from '../env';
import { FirestoreError, type Firestore, type FsDoc, type FsWrite } from '../firestore/client';
import { SERVER_TIME } from '../firestore/values';
import { HttpError, forbidden, notFound } from '../http';
import { notify, type Notice } from '../notify';

/** Appointment as stored (dates decoded by the REST client). */
export type StoredAppointment = Omit<Appointment, 'id'>;

export interface DoctorDoc {
  uid?: string;
  firstName?: string;
  lastName?: string;
  status?: boolean;
  published?: boolean;
  clinicIds?: string[];
  fees?: Record<string, number>;
}

export interface LockDoc extends LockLike {
  doctorId: string;
  location: string;
  date: string;
  end: string;
  appointmentId: string;
  /** `reschedule`: holds the new time of a patient's reschedule request. */
  purpose: 'booking' | 'reschedule';
}

export const conflict = (message: string, code = 'conflict') => new HttpError(409, code, message);

export const doctorName = (d: DoctorDoc) =>
  `Dr. ${[d.firstName, d.lastName].filter(Boolean).join(' ')}`.trim();

/** Random id like Firestore's auto ids (20 chars, URL safe). */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  return Array.from(bytes, (b) => abc[b % abc.length]).join('');
}

/** Payment reference for the UPI note, e.g. `AYR-7K3Q9P` (no 0/O/1/I to misread). */
export function paymentRef(): string {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `AYR-${Array.from(bytes, (b) => abc[b % abc.length]).join('')}`;
}

/** A doctor who can take bookings: active, published and linked to a sign-in account. */
export async function loadDoctor(db: Firestore, doctorId: string): Promise<FsDoc<DoctorDoc>> {
  const doc = await db.get<DoctorDoc>(`doctors/${doctorId}`);
  if (!doc || doc.data.status === false || doc.data.published === false)
    throw notFound('This doctor is not taking bookings.');
  if (!doc.data.uid)
    throw conflict('This doctor does not take online bookings yet.', 'not_bookable');
  return doc;
}

export async function loadSettings(db: Firestore, doctorId: string): Promise<BookingSettings> {
  const s = (await db.get<Partial<BookingSettings>>(`doctors/${doctorId}/private/settings`))?.data;
  return { ...BOOKING_DEFAULTS, payAtClinic: {}, ...(s ?? {}) } as BookingSettings;
}

/** Everything the slot calculator needs for one doctor, location and day (≈ 4 reads + locks). */
export async function slotContext(
  db: Firestore,
  doctorId: string,
  location: string,
  date: string,
  settings: BookingSettings,
  now: Date,
): Promise<{ query: SlotQuery; locks: FsDoc<LockDoc>[] }> {
  const [schedule, leaves, holiday, locks] = await Promise.all([
    db.get<ScheduleLike>(`doctors/${doctorId}/schedules/${location}`),
    db.query<LeaveLike>('leaves', { parent: `doctors/${doctorId}`, limit: 200 }),
    location === 'online' ? null : db.get(`clinics/${location}/holidays/${date}`),
    dayLocks(db, doctorId, location, date),
  ]);
  return {
    locks,
    query: {
      date,
      location,
      schedule: schedule?.data,
      leaves: leaves.map((l) => l.data),
      holiday: !!holiday,
      locks: locks.map((l) => l.data),
      policy: settings,
      now,
    },
  };
}

export function dayLocks(db: Firestore, doctorId: string, location: string, date: string) {
  return db.query<LockDoc>('slotLocks', {
    where: [
      ['doctorId', 'EQUAL', doctorId],
      ['date', 'EQUAL', date],
      ['location', 'EQUAL', location],
    ],
    limit: 300,
  });
}

/**
 * Writes that take the slot: create the lock, or take over a hold whose time ran
 * out (then that appointment expires in the same commit). Fails with 409 when the
 * slot is held or booked.
 */
export function takeLock(
  existing: FsDoc<LockDoc> | null | undefined,
  data: LockDoc,
  now: Date,
): FsWrite[] {
  const path = `slotLocks/${lockId(data.doctorId, data.location, data.date, data.start)}`;
  if (!existing) return [{ op: 'create', path, data: { ...data, createdAt: SERVER_TIME } }];
  if (lockBlocks(existing.data, now))
    throw conflict('That time was just taken. Please pick another.', 'slot_taken');
  return [
    {
      op: 'set',
      path,
      data: { ...data, createdAt: SERVER_TIME },
      ifUpdateTime: existing.updateTime,
    },
    ...(existing.data.purpose === 'reschedule'
      ? lapseRescheduleWrites(existing.data.appointmentId)
      : expireWrites(existing.data.appointmentId, 'HELD', 'The payment window ran out.')),
  ];
}

/** Deletes the lock if it still belongs to this appointment. */
export async function releaseLock(
  db: Firestore,
  id: string | undefined | null,
  appointmentId: string,
): Promise<FsWrite[]> {
  if (!id) return [];
  const lock = await db.get<LockDoc>(`slotLocks/${id}`);
  if (!lock || lock.data.appointmentId !== appointmentId) return [];
  return [{ op: 'delete', path: lock.path, ifUpdateTime: lock.updateTime }];
}

export function eventWrite(
  appointmentId: string,
  actor: 'patient' | 'doctor' | 'system',
  from: AppointmentStatus | null,
  to: AppointmentStatus,
  note?: string | null,
): FsWrite {
  return {
    op: 'create',
    path: `appointments/${appointmentId}/events/${newId()}`,
    data: { at: SERVER_TIME, actor, from, to, note: note ?? null },
  };
}

/** A reschedule request ran out of time: the original booking stands. */
export function lapseRescheduleWrites(appointmentId: string): FsWrite[] {
  const note =
    'The reschedule request was not decided before the cut-off; the original time stands.';
  return [
    {
      op: 'update',
      path: `appointments/${appointmentId}`,
      data: { status: 'CONFIRMED', reschedule: null, updatedAt: SERVER_TIME },
    },
    eventWrite(appointmentId, 'system', 'RESCHEDULE_REQUESTED', 'CONFIRMED', note),
  ];
}

export function expireWrites(
  appointmentId: string,
  from: AppointmentStatus,
  note: string,
): FsWrite[] {
  return [
    {
      op: 'update',
      path: `appointments/${appointmentId}`,
      data: { status: 'EXPIRED', holdExpiresAt: null, reason: note, updatedAt: SERVER_TIME },
    },
    eventWrite(appointmentId, 'system', from, 'EXPIRED', note),
  ];
}

/** The appointment, if the caller is its patient (or, with `doctor`, its doctor). */
export async function loadAppointment(
  db: Firestore,
  id: string,
  caller: Caller,
  as: 'patient' | 'doctor' | 'either',
): Promise<{ doc: FsDoc<StoredAppointment>; role: 'patient' | 'doctor' }> {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw notFound();
  const doc = await db.get<StoredAppointment>(`appointments/${id}`);
  if (!doc) throw notFound('Appointment not found.');
  const isPatient = doc.data.patientAccountUid === caller.uid;
  const isDoctor = caller.doctor && doc.data.doctorUid === caller.uid;
  if (as === 'patient' && isPatient) return { doc, role: 'patient' };
  if (as === 'doctor' && isDoctor) return { doc, role: 'doctor' };
  if (as === 'either' && (isPatient || isDoctor))
    return { doc, role: isDoctor ? 'doctor' : 'patient' };
  throw notFound('Appointment not found.'); // never reveal someone else's booking
}

export function requireStatus(doc: FsDoc<StoredAppointment>, allowed: AppointmentStatus[]): void {
  if (!allowed.includes(doc.data.status))
    throw conflict(
      `This appointment is ${label(doc.data.status)}, so that can no longer be done.`,
      'wrong_status',
    );
}

const label = (s: AppointmentStatus) => s.toLowerCase().replace(/_/g, ' ');

/** Runs a commit, turning lost races into a clear 409. */
export async function commitOrConflict(db: Firestore, writes: FsWrite[]): Promise<void> {
  try {
    await db.commit(writes);
  } catch (err) {
    if (err instanceof FirestoreError && (err.conflict || err.alreadyExists))
      throw conflict('Something changed while you were working. Please refresh and try again.');
    throw err;
  }
}

/** True while there is still time before the cut-off. */
export function beforeCutoff(startAt: Date, cutoffHours: number, now: Date): boolean {
  return now.getTime() < new Date(startAt).getTime() - cutoffHours * 3_600_000;
}

export const todayIst = (now: Date) => istParts(now).date;

/** Human time for messages: "Tue 8 Dec, 10:30". */
export function when(a: Pick<StoredAppointment, 'date' | 'start'>): string {
  const d = new Date(`${a.date}T00:00:00Z`);
  const day = d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  return `${day}, ${a.start}`;
}

/** Tells the patient (in-app, push and email) without failing the request. */
export function tellPatient(
  env: Env,
  ctx: ExecutionContext,
  a: StoredAppointment,
  id: string,
  notice: Omit<Notice, 'uid' | 'email' | 'link'>,
): void {
  ctx.waitUntil(
    notify(env, {
      ...notice,
      uid: a.patientAccountUid ?? undefined,
      email: a.patientEmail ?? undefined,
      link: `/patient/appointments/${id}`,
    }),
  );
}

/** Tells the doctor (in-app and push; their email is their Google account). */
export function tellDoctor(
  env: Env,
  ctx: ExecutionContext,
  a: StoredAppointment,
  id: string,
  notice: Omit<Notice, 'uid' | 'link'>,
  link = `/doctor/requests`,
): void {
  ctx.waitUntil(notify(env, { ...notice, uid: a.doctorUid, link: link.replace(':id', id) }));
}

export { forbidden };
