import { Appointment } from './types';

/** Today's queue (DOC-16), in the order the doctor works through it. */
export interface QueueGroups {
  /** Called in and not yet finished. */
  withDoctor: Appointment[];
  /** Checked in, waiting to be called (by arrival). */
  waiting: Appointment[];
  /** Confirmed, not arrived yet (by time). */
  expected: Appointment[];
  /** Requests or payments the doctor has not confirmed. */
  unconfirmed: Appointment[];
  /** Completed or no-show (latest first). */
  done: Appointment[];
  /** Cancelled, rejected or expired today. */
  dropped: number;
}

const time = (d: Date | string | null | undefined) => (d ? new Date(d).getTime() : 0);

export function queueGroups(rows: Appointment[]): QueueGroups {
  const g: QueueGroups = {
    withDoctor: [],
    waiting: [],
    expected: [],
    unconfirmed: [],
    done: [],
    dropped: 0,
  };
  for (const a of rows) {
    switch (a.status) {
      case 'CHECKED_IN':
        (a.calledAt ? g.withDoctor : g.waiting).push(a);
        break;
      case 'CONFIRMED':
      case 'RESCHEDULE_REQUESTED':
        g.expected.push(a);
        break;
      case 'HELD':
      case 'REQUESTED':
      case 'PAYMENT_SUBMITTED':
        g.unconfirmed.push(a);
        break;
      case 'COMPLETED':
      case 'NO_SHOW':
        g.done.push(a);
        break;
      default:
        g.dropped++;
    }
  }
  g.withDoctor.sort((a, b) => time(a.calledAt) - time(b.calledAt));
  g.waiting.sort(
    (a, b) => time(a.checkedInAt) - time(b.checkedInAt) || time(a.startAt) - time(b.startAt),
  );
  g.expected.sort((a, b) => time(a.startAt) - time(b.startAt));
  g.unconfirmed.sort((a, b) => time(a.startAt) - time(b.startAt));
  g.done.sort((a, b) => time(b.updatedAt ?? b.startAt) - time(a.updatedAt ?? a.startAt));
  return g;
}

/** "Waiting 12 min" from arrival; empty when unknown. */
export function waitedFor(a: Pick<Appointment, 'checkedInAt'>, now = new Date()): string {
  if (!a.checkedInAt) return '';
  const min = Math.max(0, Math.round((now.getTime() - time(a.checkedInAt)) / 60_000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
}
