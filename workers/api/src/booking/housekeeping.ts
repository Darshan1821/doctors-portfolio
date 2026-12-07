import type { Env } from '../env';
import { Firestore, FirestoreError, type FsDoc, type FsWrite } from '../firestore/client';
import { SERVER_TIME } from '../firestore/values';
import { notify } from '../notify';
import {
  eventWrite,
  expireWrites,
  lapseRescheduleWrites,
  releaseLock,
  todayIst,
  when,
  type StoredAppointment,
} from './engine';
import { addDaysIso } from '../../../../src/app/data/booking/slots';

type Doc = FsDoc<StoredAppointment & { reminders?: { day?: boolean; soon?: boolean } | null }>;

const HOUR = 3_600_000;

export interface HousekeepingCounts {
  holds: number;
  unconfirmed: number;
  reschedules: number;
  reminders: number;
}

/**
 * Booking housekeeping, every 15 minutes (PRD §6.1, §8.6). Each query is a
 * single-field equality (no composite index) and usually returns nothing, so a
 * run costs a handful of reads. Each appointment is its own commit with an
 * `updateTime` precondition: if a person acted on it meanwhile, their change wins.
 */
export async function bookingHousekeeping(env: Env, now = new Date()): Promise<HousekeepingCounts> {
  const db = new Firestore(env);
  const counts: HousekeepingCounts = { holds: 0, unconfirmed: 0, reschedules: 0, reminders: 0 };
  const byStatus = (status: string) =>
    db.query<Doc['data']>('appointments', { where: [['status', 'EQUAL', status]], limit: 200 });

  // 1. Unpaid holds whose window ran out: free the slot.
  for (const a of await byStatus('HELD')) {
    if (new Date(a.data.holdExpiresAt ?? 0) > now) continue;
    if (
      await apply(db, a, [
        ...(await releaseLock(db, a.data.lockId, a.id)),
        ...expireWrites(a.id, 'HELD', 'The payment window ran out.'),
      ])
    )
      counts.holds++;
  }

  // 2. Never confirmed by the time of the visit: expire, and flag any payment for refund.
  for (const status of ['REQUESTED', 'PAYMENT_SUBMITTED']) {
    for (const a of await byStatus(status)) {
      if (new Date(a.data.startAt) > now) continue;
      const paid = a.data.payment.mode === 'upi' && !!a.data.payment.utr;
      const note = 'Not confirmed before the appointment time.';
      const ok = await apply(db, a, [
        ...(await releaseLock(db, a.data.lockId, a.id)),
        {
          op: 'update',
          path: a.path,
          data: {
            status: 'EXPIRED',
            reason: note,
            refund: paid
              ? {
                  status: 'pending',
                  amount: a.data.payment.amount,
                  ref: null,
                  note: null,
                  at: null,
                }
              : null,
            updatedAt: SERVER_TIME,
          },
        },
        eventWrite(a.id, 'system', a.data.status, 'EXPIRED', note),
      ]);
      if (!ok) continue;
      counts.unconfirmed++;
      if (paid)
        await notify(env, {
          uid: a.data.doctorUid,
          type: 'booking.expired',
          title: `Refund due: ${a.data.patientName}`,
          body: `The booking for ${when(a.data)} was never confirmed. Please refund ₹${a.data.payment.amount}.`,
          link: `/doctor/calendar`,
        });
    }
  }

  // 3. Reschedule requests nobody decided by the cut-off: the original time stands.
  for (const a of await byStatus('RESCHEDULE_REQUESTED')) {
    const r = a.data.reschedule;
    if (r && new Date(r.expiresAt) > now) continue;
    if (
      await apply(db, a, [
        ...(await releaseLock(db, r?.lockId, a.id)),
        ...lapseRescheduleWrites(a.id),
      ])
    )
      counts.reschedules++;
  }

  // 4. Reminders (PAT-42), hourly: a day before and two hours before.
  if (now.getUTCMinutes() < 15) counts.reminders = await sendReminders(env, db, now);
  return counts;
}

async function sendReminders(env: Env, db: Firestore, now: Date): Promise<number> {
  const today = todayIst(now);
  const rows = await db.query<Doc['data']>('appointments', {
    where: [
      ['status', 'EQUAL', 'CONFIRMED'],
      ['date', 'IN', [today, addDaysIso(today, 1)]],
    ],
    limit: 300,
  });
  let sent = 0;
  for (const a of rows) {
    const until = new Date(a.data.startAt).getTime() - now.getTime();
    if (until <= 0 || (!a.data.patientAccountUid && !a.data.patientEmail)) continue;
    const r = a.data.reminders ?? {};
    const kind =
      until <= 2 * HOUR && !r.soon
        ? 'soon'
        : until <= 24 * HOUR && !r.day && !r.soon
          ? 'day'
          : null;
    if (!kind) continue;
    // Mark first, so a failed send is never repeated every hour.
    const marked = await apply(db, a, [
      {
        op: 'update',
        path: a.path,
        data: { reminders: { ...r, [kind]: true, ...(kind === 'soon' ? { day: true } : {}) } },
      },
    ]);
    if (!marked) continue;
    await notify(env, {
      uid: a.data.patientAccountUid ?? undefined,
      email: a.data.patientEmail ?? undefined,
      type: 'booking.reminder',
      title:
        kind === 'soon'
          ? `Soon: ${a.data.doctorName} at ${a.data.start}`
          : `Tomorrow: ${a.data.doctorName}`,
      body: `${when(a.data)} · ${a.data.locationName}`,
      link: `/patient/appointments/${a.id}`,
    });
    sent++;
  }
  return sent;
}

/** Commits only if the appointment is unchanged since it was read. */
async function apply(db: Firestore, a: Doc, writes: FsWrite[]): Promise<boolean> {
  const guarded = writes.map((w) =>
    w.op !== 'create' && w.path === a.path ? { ...w, ifUpdateTime: a.updateTime } : w,
  );
  try {
    await db.commit(guarded);
    return true;
  } catch (err) {
    if (err instanceof FirestoreError && (err.conflict || err.alreadyExists)) return false;
    console.error(`housekeeping: ${a.id} failed`, err);
    return false;
  }
}
