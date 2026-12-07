import { addDays, dayRange, formatDay, todayIst } from './ist';

describe('IST date helpers', () => {
  it('uses the clinic date, not UTC, near midnight', () => {
    // 2026-12-06 20:00 UTC is already 7 Dec 01:30 in India.
    expect(todayIst(new Date('2026-12-06T20:00:00Z'))).toBe('2026-12-07');
  });

  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });

  it('builds a range of days', () => {
    expect(dayRange('2026-12-30', 3)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
  });

  it('formats without time-zone drift', () => {
    expect(formatDay('2026-12-07', { weekday: 'short' }, 'en-IN')).toBe('Mon');
    expect(formatDay('2026-12-07', { day: 'numeric' })).toBe('7');
  });
});
