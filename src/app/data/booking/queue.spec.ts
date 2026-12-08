import { describe, expect, it } from 'vitest';
import { queueGroups, waitedFor } from './queue';
import { Appointment } from './types';

const at = (hhmm: string) => new Date(`2026-12-08T${hhmm}:00+05:30`);
const a = (id: string, status: Appointment['status'], extra: Partial<Appointment> = {}) =>
  ({ id, status, startAt: at('10:00'), ...extra }) as Appointment;

describe('queueGroups', () => {
  it('sorts visits into the order the doctor works', () => {
    const g = queueGroups([
      a('late', 'CHECKED_IN', { checkedInAt: at('09:50') }),
      a('early', 'CHECKED_IN', { checkedInAt: at('09:30') }),
      a('in', 'CHECKED_IN', { checkedInAt: at('09:20'), calledAt: at('09:40') }),
      a('b', 'CONFIRMED', { startAt: at('11:00') }),
      a('c', 'RESCHEDULE_REQUESTED', { startAt: at('10:30') }),
      a('r', 'PAYMENT_SUBMITTED'),
      a('done', 'COMPLETED'),
      a('x', 'CANCELLED'),
    ]);
    expect(g.withDoctor.map((x) => x.id)).toEqual(['in']);
    expect(g.waiting.map((x) => x.id)).toEqual(['early', 'late']);
    expect(g.expected.map((x) => x.id)).toEqual(['c', 'b']);
    expect(g.unconfirmed.map((x) => x.id)).toEqual(['r']);
    expect(g.done.map((x) => x.id)).toEqual(['done']);
    expect(g.dropped).toBe(1);
  });

  it('says how long someone has waited', () => {
    expect(waitedFor({ checkedInAt: at('09:30') }, at('09:42'))).toBe('12 min');
    expect(waitedFor({ checkedInAt: at('08:00') }, at('09:05'))).toBe('1 h 5 min');
    expect(waitedFor({ checkedInAt: null })).toBe('');
  });
});
