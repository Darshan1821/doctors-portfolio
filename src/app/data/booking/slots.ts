/**
 * Slot computation (PRD §8.7, ADR-005), shared by the browser (what to show) and
 * the Worker (what to accept). Plain TypeScript with no framework imports.
 *
 * Every date is a `yyyy-MM-dd` calendar day and every time an `HH:mm` wall-clock
 * time in India (UTC+05:30 all year, no daylight saving), so the result never
 * depends on the device's time zone.
 */

export const IST_OFFSET_MIN = 330;

export interface SessionWindow {
  from: string;
  to: string;
}

export interface ScheduleLike {
  days: Partial<Record<string, SessionWindow[]>>;
  slotMinutes: number;
  bufferMinutes: number;
  active?: boolean;
}

export interface LeaveLike {
  from: string;
  to: string;
  locationIds?: string[] | null;
  startTime?: string | null;
  endTime?: string | null;
}

export type LockStatus = 'HELD' | 'BOOKED';

/** `slotLocks/{id}`: public, no personal data. */
export interface LockLike {
  start: string;
  status: LockStatus;
  /** Only for `HELD`; a passed time frees the slot even before cleanup runs. */
  holdExpiresAt?: Date | string | number | null;
}

export interface SlotPolicy {
  minLeadHours: number;
  bookingHorizonDays: number;
}

export interface SlotQuery {
  date: string;
  location: string;
  schedule: ScheduleLike | null | undefined;
  leaves: LeaveLike[];
  /** The clinic is closed that day (admin holiday). Ignored for online. */
  holiday: boolean;
  locks: LockLike[];
  policy: SlotPolicy;
  now: Date;
}

export interface Slot {
  start: string;
  end: string;
  /** The instant the slot starts. */
  startAt: Date;
  available: boolean;
  /** Why it cannot be booked; absent when available. */
  reason?: 'booked' | 'past' | 'leave';
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const isTime = (v: unknown): v is string => typeof v === 'string' && TIME.test(v);
export const isDate = (v: unknown): v is string =>
  typeof v === 'string' && DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

export const toMinutes = (t: string): number => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const fromMinutes = (m: number): string =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** The instant of an Indian wall-clock date and time. */
export function istInstant(date: string, time: string): Date {
  const [y, mo, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, d) + (toMinutes(time) - IST_OFFSET_MIN) * 60_000);
}

/** Indian calendar date and time of an instant. */
export function istParts(at: Date): { date: string; time: string } {
  const shifted = new Date(at.getTime() + IST_OFFSET_MIN * 60_000);
  const iso = shifted.toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

export function addDaysIso(date: string, days: number): string {
  const [y, mo, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, d + days)).toISOString().slice(0, 10);
}

/** 0 = Sunday, as `WeeklySchedule.days` keys. */
export const dayOfWeek = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay();

/** `slotLocks` document id: one per doctor, location and start, so a second booking cannot exist. */
export function lockId(doctorId: string, location: string, date: string, start: string): string {
  return `${doctorId}_${location}_${date.replace(/-/g, '')}_${start.replace(':', '')}`;
}

const toMillis = (v: LockLike['holdExpiresAt']): number =>
  v == null ? Number.POSITIVE_INFINITY : v instanceof Date ? v.getTime() : new Date(v).getTime();

/** A lock blocks its slot unless it is a hold whose time has run out. */
export function lockBlocks(lock: LockLike, now: Date): boolean {
  return lock.status === 'BOOKED' || toMillis(lock.holdExpiresAt) > now.getTime();
}

function onLeave(leaves: LeaveLike[], date: string, location: string, from: number, to: number) {
  return leaves.some((l) => {
    if (date < l.from || date > l.to) return false;
    if (l.locationIds?.length && !l.locationIds.includes(location)) return false;
    if (!l.startTime || !l.endTime) return true;
    return from < toMinutes(l.endTime) && toMinutes(l.startTime) < to;
  });
}

/**
 * Every slot the schedule makes on `date`, each marked available or not.
 * Slots are `slotMinutes` long with `bufferMinutes` between them, and must end
 * inside their session. Not bookable: before now + lead time, past the booking
 * horizon (no slots at all), on leave or a clinic holiday (no slots at all for a
 * full-day closure), or already locked.
 */
export function computeSlots(q: SlotQuery): Slot[] {
  const s = q.schedule;
  if (!s || s.active === false || !isDate(q.date)) return [];
  if (q.location !== 'online' && q.holiday) return [];
  const today = istParts(q.now).date;
  if (q.date < today || q.date > addDaysIso(today, q.policy.bookingHorizonDays)) return [];

  const step = Math.max(5, s.slotMinutes);
  const gap = Math.max(0, s.bufferMinutes ?? 0);
  const earliest = q.now.getTime() + q.policy.minLeadHours * 3_600_000;
  const taken = new Set(q.locks.filter((l) => lockBlocks(l, q.now)).map((l) => l.start));

  const out: Slot[] = [];
  const sessions = [...(s.days[String(dayOfWeek(q.date))] ?? [])]
    .filter((w) => isTime(w.from) && isTime(w.to))
    .sort((a, b) => a.from.localeCompare(b.from));
  for (const w of sessions) {
    const end = toMinutes(w.to);
    for (let m = toMinutes(w.from); m + step <= end; m += step + gap) {
      const start = fromMinutes(m);
      const startAt = istInstant(q.date, start);
      const slot: Slot = { start, end: fromMinutes(m + step), startAt, available: true };
      if (onLeave(q.leaves, q.date, q.location, m, m + step)) continue;
      if (startAt.getTime() < earliest) slot.reason = 'past';
      else if (taken.has(start)) slot.reason = 'booked';
      slot.available = !slot.reason;
      out.push(slot);
    }
  }
  return out;
}

/** The slot starting at `start`, if it exists and can be booked. */
export function findBookable(q: SlotQuery, start: string): Slot | undefined {
  return computeSlots(q).find((s) => s.start === start && s.available);
}
