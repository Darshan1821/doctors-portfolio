/**
 * Calendar-date helpers. Dates are ISO strings `YYYY-MM-DD` interpreted in
 * Asia/Kolkata (PRD §7), which avoids device time-zone drift.
 */
export const CLINIC_TIME_ZONE = 'Asia/Kolkata';

export type IsoDate = string;

/** Today's date in the clinic time zone. */
export function todayIst(now: Date = new Date()): IsoDate {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: CLINIC_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

function toUtcNoon(iso: IsoDate): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
}

export function addDays(iso: IsoDate, days: number): IsoDate {
  const date = toUtcNoon(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function dayRange(start: IsoDate, count: number): IsoDate[] {
  return Array.from({ length: count }, (_, i) => addDays(start, i));
}

export function formatDay(
  iso: IsoDate,
  options: Intl.DateTimeFormatOptions,
  locale = 'en-IN',
): string {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(toUtcNoon(iso));
}
