import {
  SlotQuery,
  addDaysIso,
  computeSlots,
  findBookable,
  istInstant,
  istParts,
  lockId,
} from './slots';

// 2026-12-07 is a Monday. "Now" is 08:00 in India.
const NOW = istInstant('2026-12-07', '08:00');

const base = (over: Partial<SlotQuery> = {}): SlotQuery => ({
  date: '2026-12-08', // Tuesday
  location: 'c1',
  schedule: {
    days: {
      '2': [
        { from: '10:00', to: '11:00' },
        { from: '17:00', to: '18:00' },
      ],
    },
    slotMinutes: 15,
    bufferMinutes: 0,
    active: true,
  },
  leaves: [],
  holiday: false,
  locks: [],
  policy: { minLeadHours: 2, bookingHorizonDays: 30 },
  now: NOW,
  ...over,
});
const starts = (q: SlotQuery) => computeSlots(q).map((s) => s.start);
const open = (q: SlotQuery) =>
  computeSlots(q)
    .filter((s) => s.available)
    .map((s) => s.start);

describe('IST helpers', () => {
  it('converts wall-clock India time to an instant and back, whatever the device zone', () => {
    const at = istInstant('2026-12-08', '10:30');
    expect(at.toISOString()).toBe('2026-12-08T05:00:00.000Z');
    expect(istParts(at)).toEqual({ date: '2026-12-08', time: '10:30' });
    // 00:15 in India is still the previous day in UTC.
    expect(istParts(istInstant('2026-12-08', '00:15')).date).toBe('2026-12-08');
  });

  it('adds days across month ends and builds lock ids', () => {
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
    expect(lockId('d1', 'online', '2026-12-08', '09:30')).toBe('d1_online_20261208_0930');
  });
});

describe('computeSlots', () => {
  it('splits each session into slots that end inside it', () => {
    expect(starts(base())).toEqual([
      '10:00',
      '10:15',
      '10:30',
      '10:45',
      '17:00',
      '17:15',
      '17:30',
      '17:45',
    ]);
  });

  it('leaves the buffer between slots and drops a slot that would overrun', () => {
    const q = base({
      schedule: {
        days: { '2': [{ from: '10:00', to: '11:00' }] },
        slotMinutes: 20,
        bufferMinutes: 5,
      },
    });
    expect(starts(q)).toEqual(['10:00', '10:25']);
  });

  it('has nothing on days without hours, inactive schedules, past days or past the horizon', () => {
    expect(starts(base({ date: '2026-12-09' }))).toEqual([]);
    expect(starts(base({ schedule: { ...base().schedule!, active: false } }))).toEqual([]);
    expect(starts(base({ date: '2026-12-01' }))).toEqual([]);
    expect(starts(base({ policy: { minLeadHours: 0, bookingHorizonDays: 0 } }))).toEqual([]);
  });

  it('closes clinics on holidays but not online consultations', () => {
    expect(starts(base({ holiday: true }))).toEqual([]);
    expect(starts(base({ holiday: true, location: 'online' })).length).toBe(8);
  });

  it('marks slots inside the lead time as past', () => {
    const q = base({
      date: '2026-12-07',
      schedule: { ...base().schedule!, days: { '1': [{ from: '09:00', to: '11:00' }] } },
    });
    // now 08:00 + 2 h lead → first bookable is 10:00
    expect(open(q)[0]).toBe('10:00');
    expect(computeSlots(q).find((s) => s.start === '09:45')?.reason).toBe('past');
  });

  it('hides slots on leave: full days, part days and other locations', () => {
    expect(starts(base({ leaves: [{ from: '2026-12-08', to: '2026-12-10' }] }))).toEqual([]);
    expect(
      starts(
        base({
          leaves: [{ from: '2026-12-08', to: '2026-12-08', startTime: '10:20', endTime: '17:10' }],
        }),
      ),
    ).toEqual(['10:00', '17:15', '17:30', '17:45']);
    expect(
      starts(base({ leaves: [{ from: '2026-12-08', to: '2026-12-08', locationIds: ['c2'] }] }))
        .length,
    ).toBe(8);
  });

  it('marks booked slots and live holds; an expired hold is free again', () => {
    const q = base({
      locks: [
        { start: '10:00', status: 'BOOKED' },
        { start: '10:15', status: 'HELD', holdExpiresAt: new Date(NOW.getTime() + 60_000) },
        { start: '10:30', status: 'HELD', holdExpiresAt: new Date(NOW.getTime() - 60_000) },
        { start: '10:45', status: 'HELD', holdExpiresAt: null },
      ],
    });
    expect(open(q).slice(0, 2)).toEqual(['10:30', '17:00']);
    expect(findBookable(q, '10:00')).toBeUndefined();
    expect(findBookable(q, '10:30')?.end).toBe('10:45');
    expect(findBookable(q, '10:05')).toBeUndefined();
  });
});
