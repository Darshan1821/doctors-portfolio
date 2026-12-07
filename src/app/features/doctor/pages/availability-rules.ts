import { Leave, Session, WeeklySchedule } from '../data/doctor-models';

export type DayKey = '0' | '1' | '2' | '3' | '4' | '5' | '6';

/** Monday first, as the clinic's week reads; `0` is Sunday (JS `getDay`). */
export const DAY_KEYS: DayKey[] = ['1', '2', '3', '4', '5', '6', '0'];
export const DAY_NAMES: Record<DayKey, string> = {
  '0': 'Sunday',
  '1': 'Monday',
  '2': 'Tuesday',
  '3': 'Wednesday',
  '4': 'Thursday',
  '5': 'Friday',
  '6': 'Saturday',
};

export const emptyWeek = (): Record<DayKey, Session[]> => ({
  '0': [],
  '1': [],
  '2': [],
  '3': [],
  '4': [],
  '5': [],
  '6': [],
});

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const overlaps = (a: Session, b: Session) => a.from < b.to && b.from < a.to;

/**
 * Plain-language problems with a week of hours: bad or reversed times, sessions
 * that overlap on the same day, and clashes with the doctor's hours elsewhere
 * (they cannot be in two places at once). Empty when the week can be saved.
 */
export function findProblems(
  week: Record<DayKey, Session[]>,
  locationId: string,
  others: Pick<WeeklySchedule, 'id' | 'days'>[],
  names: Map<string, string>,
): string[] {
  const out: string[] = [];
  for (const d of DAY_KEYS) {
    const day = DAY_NAMES[d];
    const sessions = week[d] ?? [];
    sessions.forEach((s, i) => {
      if (!TIME.test(s.from) || !TIME.test(s.to)) out.push(`${day}: enter both times.`);
      else if (s.from >= s.to) out.push(`${day}: ${s.from}–${s.to} ends before it starts.`);
      for (const t of sessions.slice(i + 1))
        if (overlaps(s, t)) out.push(`${day}: ${s.from}–${s.to} overlaps ${t.from}–${t.to}.`);
    });
    for (const other of others) {
      if (other.id === locationId) continue;
      for (const s of sessions)
        for (const t of other.days?.[d] ?? [])
          if (overlaps(s, t))
            out.push(
              `${day}: ${s.from}–${s.to} clashes with your hours at ${names.get(other.id) ?? 'another clinic'} (${t.from}–${t.to}).`,
            );
    }
  }
  return [...new Set(out)];
}

/** Today's date in India as `yyyy-MM-dd`. */
export function istToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
}

const fmt = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

/** "Mon 22 Dec – Wed 24 Dec · 14:00–18:00 · Online" */
export function leaveLabel(l: Leave, names: Map<string, string>): string {
  const dates = l.from === l.to ? fmt(l.from) : `${fmt(l.from)} – ${fmt(l.to)}`;
  const time = l.startTime && l.endTime ? ` · ${l.startTime}–${l.endTime}` : ' · all day';
  const where = l.locationIds?.length
    ? ` · ${l.locationIds.map((id) => names.get(id) ?? 'a clinic').join(', ')}`
    : ' · everywhere';
  return dates + time + where;
}
