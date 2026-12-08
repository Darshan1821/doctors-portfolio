import { describe, expect, it } from 'vitest';
import { Prescription } from '../clinical/rx';
import { VisitFeedback } from '../engagement/feedback';
import { periodDays, ratingSummary, rxTops, summarise, topCounts, weekBars } from './analytics';
import { Appointment } from './types';

const appt = (date: string, status: Appointment['status'], extra: Partial<Appointment> = {}) =>
  ({
    date,
    status,
    type: 'new',
    source: 'online',
    patientId: 'p1',
    locationName: 'Rajkot',
    ...extra,
  }) as Appointment;

describe('analytics', () => {
  it('covers whole weeks, Monday first, ending this week', () => {
    const days = periodDays('2026-12-08', 2); // a Tuesday
    expect(days).toHaveLength(14);
    expect(days[0]).toBe('2026-11-30');
    expect(days[13]).toBe('2026-12-13');
  });

  it('counts weeks and the summary, ignoring holds and rejections', () => {
    const days = periodDays('2026-12-08', 2);
    const rows = [
      appt('2026-11-30', 'COMPLETED'),
      appt('2026-12-01', 'NO_SHOW', { type: 'follow-up' }),
      appt('2026-12-07', 'COMPLETED', { patientId: 'p2', source: 'walk-in', type: 'therapy' }),
      appt('2026-12-08', 'CANCELLED'),
      appt('2026-12-09', 'CONFIRMED'),
      appt('2026-12-09', 'HELD'),
      appt('2026-12-10', 'REJECTED'),
      appt('2026-10-01', 'COMPLETED'),
    ];
    expect(weekBars(days, rows)).toEqual([
      { start: '2026-11-30', completed: 1, noShow: 1, cancelled: 0, open: 0 },
      { start: '2026-12-07', completed: 1, noShow: 0, cancelled: 1, open: 1 },
    ]);
    const s = summarise(rows.slice(0, 7));
    expect(s).toMatchObject({
      booked: 5,
      completed: 2,
      noShow: 1,
      cancelled: 1,
      walkIn: 1,
      online: 4,
      patients: 2,
    });
    expect(s.noShowRate).toBeCloseTo(1 / 3);
    expect(s.byType).toEqual({ new: 3, 'follow-up': 1, therapy: 1 });
    expect(summarise([]).noShowRate).toBeNull();
  });

  it('ranks labels case-insensitively and reads prescriptions once per amendment', () => {
    expect(topCounts(['amlapitta', 'Amlapitta ', 'Sandhivata', '', null])).toEqual([
      { label: 'Amlapitta', count: 2 },
      { label: 'Sandhivata', count: 1 },
    ]);
    const rx = (roga: string, therapies: string[], extra: Partial<Prescription> = {}) =>
      ({
        status: 'final',
        content: { diagnosis: { roga }, procedures: therapies.map((name) => ({ name })) },
        ...extra,
      }) as unknown as Prescription;
    const t = rxTops([
      rx('Amlapitta', ['Virechana']),
      rx('Amlapitta', ['Virechana'], { supersededBy: 'x' }),
      rx('Amavata', ['Basti', 'Virechana']),
    ]);
    expect(t.issued).toBe(2);
    expect(t.diagnoses[0]).toEqual({ label: 'Amavata', count: 1 });
    expect(t.therapies[0]).toEqual({ label: 'Virechana', count: 2 });
  });

  it('averages ratings in the period only', () => {
    const fb = [
      { date: '2026-12-01', rating: 5 },
      { date: '2026-12-02', rating: 4 },
      { date: '2026-01-01', rating: 1 },
    ] as VisitFeedback[];
    expect(ratingSummary(fb, periodDays('2026-12-08', 2))).toEqual({ count: 2, average: 4.5 });
  });
});
