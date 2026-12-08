import { Prescription } from '../clinical/rx';
import { VisitFeedback } from '../engagement/feedback';
import { IsoDate, addDays, dayRange } from '../../shared/time/ist';
import { Appointment, AppointmentStatus, ConsultType } from './types';

/**
 * DOC-42: the doctor's practice at a glance, computed in the browser from the
 * same per-day queries as the ledger (no composite index, nothing stored).
 */
export const RANGE_WEEKS = [4, 12, 26] as const;
export type RangeWeeks = (typeof RANGE_WEEKS)[number];

/** Never became a real booking: not counted anywhere. */
const IGNORED: AppointmentStatus[] = ['HELD', 'EXPIRED', 'REJECTED'];

/** Whole weeks (Monday first) ending with the current one: `weeks * 7` days up to Sunday. */
export function periodDays(today: IsoDate, weeks: number): IsoDate[] {
  const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // Mon 0 … Sun 6
  const start = addDays(today, -dow - (weeks - 1) * 7);
  return dayRange(start, weeks * 7);
}

export interface WeekBar {
  /** Monday, yyyy-MM-dd. */
  start: IsoDate;
  completed: number;
  noShow: number;
  cancelled: number;
  /** Still to happen (or not yet marked). */
  open: number;
}

export function weekBars(days: IsoDate[], rows: Appointment[]): WeekBar[] {
  const bars: WeekBar[] = [];
  for (let i = 0; i < days.length; i += 7)
    bars.push({ start: days[i], completed: 0, noShow: 0, cancelled: 0, open: 0 });
  const index = new Map(days.map((d, i) => [d, Math.floor(i / 7)]));
  for (const a of rows) {
    const w = index.get(a.date);
    if (w === undefined || IGNORED.includes(a.status)) continue;
    const b = bars[w];
    if (a.status === 'COMPLETED') b.completed++;
    else if (a.status === 'NO_SHOW') b.noShow++;
    else if (a.status === 'CANCELLED') b.cancelled++;
    else b.open++;
  }
  return bars;
}

export interface Summary {
  booked: number;
  completed: number;
  noShow: number;
  cancelled: number;
  /** No-shows out of visits that were due (completed + no-show); null when none. */
  noShowRate: number | null;
  byType: Record<ConsultType, number>;
  walkIn: number;
  online: number;
  /** Distinct patients seen (completed). */
  patients: number;
  byPlace: { label: string; count: number }[];
}

export function summarise(rows: Appointment[]): Summary {
  const real = rows.filter((a) => !IGNORED.includes(a.status));
  const completed = real.filter((a) => a.status === 'COMPLETED');
  const noShow = real.filter((a) => a.status === 'NO_SHOW').length;
  const byType: Record<ConsultType, number> = { new: 0, 'follow-up': 0, therapy: 0 };
  for (const a of real) if (a.type in byType) byType[a.type]++;
  return {
    booked: real.length,
    completed: completed.length,
    noShow,
    cancelled: real.filter((a) => a.status === 'CANCELLED').length,
    noShowRate: completed.length + noShow ? noShow / (completed.length + noShow) : null,
    byType,
    walkIn: real.filter((a) => a.source === 'walk-in').length,
    online: real.filter((a) => a.source !== 'walk-in').length,
    patients: new Set(completed.map((a) => a.patientId)).size,
    byPlace: topCounts(real.map((a) => a.locationName)),
  };
}

/** Most frequent labels, case- and space-insensitive; the commonest spelling is shown. */
export function topCounts(
  values: (string | null | undefined)[],
  n = 5,
): { label: string; count: number }[] {
  // Per lower-cased key: total count and how often each spelling was used.
  const seen = new Map<string, { count: number; spellings: Map<string, number> }>();
  for (const raw of values) {
    const label = raw?.trim().replace(/\s+/g, ' ');
    if (!label) continue;
    const key = label.toLowerCase();
    const hit = seen.get(key) ?? { count: 0, spellings: new Map<string, number>() };
    hit.count++;
    hit.spellings.set(label, (hit.spellings.get(label) ?? 0) + 1);
    seen.set(key, hit);
  }
  return [...seen.values()]
    .map(({ count, spellings }) => ({ label: commonest(spellings), count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, n);
}

/** The most used spelling; on a tie, the one starting with a capital. */
function commonest(spellings: Map<string, number>): string {
  return [...spellings].sort(
    ([a, x], [b, y]) =>
      y - x || Number(b[0] !== b[0].toLowerCase()) - Number(a[0] !== a[0].toLowerCase()),
  )[0][0];
}

/** Top diagnoses and therapies from issued prescriptions (amended ones count once). */
export function rxTops(rx: Prescription[]) {
  const current = rx.filter((r) => r.status === 'final' && !r.supersededBy);
  return {
    issued: current.length,
    diagnoses: topCounts(current.map((r) => r.content.diagnosis.roga)),
    therapies: topCounts(current.flatMap((r) => r.content.procedures.map((p) => p.name))),
  };
}

export function ratingSummary(feedback: VisitFeedback[], days: IsoDate[]) {
  const from = days[0];
  const to = days[days.length - 1];
  const inRange = feedback.filter((f) => f.date >= from && f.date <= to);
  const total = inRange.reduce((s, f) => s + f.rating, 0);
  return {
    count: inRange.length,
    average: inRange.length ? Math.round((total / inRange.length) * 10) / 10 : null,
  };
}
