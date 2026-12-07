import { emptyWeek, findProblems, istToday, leaveLabel } from './availability-rules';

const names = new Map([
  ['c1', 'Rajkot'],
  ['online', 'Online'],
]);

describe('findProblems', () => {
  it('accepts a normal week', () => {
    const w = emptyWeek();
    w['1'] = [
      { from: '10:00', to: '13:00' },
      { from: '17:00', to: '20:00' },
    ];
    expect(findProblems(w, 'c1', [], names)).toEqual([]);
  });

  it('flags reversed, missing and overlapping times', () => {
    const w = emptyWeek();
    w['2'] = [
      { from: '13:00', to: '10:00' },
      { from: '', to: '12:00' },
    ];
    w['3'] = [
      { from: '10:00', to: '13:00' },
      { from: '12:00', to: '14:00' },
    ];
    const p = findProblems(w, 'c1', [], names);
    expect(p).toContain('Tuesday: 13:00–10:00 ends before it starts.');
    expect(p).toContain('Tuesday: enter both times.');
    expect(p).toContain('Wednesday: 10:00–13:00 overlaps 12:00–14:00.');
  });

  it('flags clashes with hours at another location, but not back-to-back sessions', () => {
    const w = emptyWeek();
    w['1'] = [{ from: '10:00', to: '13:00' }];
    const other = emptyWeek();
    other['1'] = [{ from: '12:30', to: '14:00' }];
    const touching = emptyWeek();
    touching['1'] = [{ from: '13:00', to: '14:00' }];
    expect(findProblems(w, 'c1', [{ id: 'online', days: other }], names)).toEqual([
      'Monday: 10:00–13:00 clashes with your hours at Online (12:30–14:00).',
    ]);
    expect(findProblems(w, 'c1', [{ id: 'online', days: touching }], names)).toEqual([]);
  });
});

describe('dates', () => {
  it('uses the India date', () => {
    // 20:00 UTC is already the next day in India.
    expect(istToday(new Date('2026-12-07T20:00:00Z'))).toBe('2026-12-08');
  });

  it('describes time off', () => {
    expect(
      leaveLabel({ id: 'l', from: '2026-12-24', to: '2026-12-24', locationIds: ['c1'] }, names),
    ).toMatch(/24 Dec · all day · Rajkot$/);
    expect(
      leaveLabel(
        { id: 'l', from: '2026-12-24', to: '2026-12-26', startTime: '14:00', endTime: '18:00' },
        names,
      ),
    ).toMatch(/– .*26 Dec · 14:00–18:00 · everywhere$/);
  });
});
