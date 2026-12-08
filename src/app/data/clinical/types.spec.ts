import { ageFrom, ageSex, newestFirst } from './types';

describe('clinical helpers', () => {
  const today = new Date(2026, 11, 7); // 7 Dec 2026

  it('counts whole years, before and after the birthday', () => {
    expect(ageFrom('1990-12-07', today)).toBe(36);
    expect(ageFrom('1990-12-08', today)).toBe(35);
    expect(ageFrom('bad', today)).toBeNull();
    expect(ageFrom(null, today)).toBeNull();
  });

  it('labels age and sex, leaving out what is missing', () => {
    expect(ageSex({ dob: null, gender: 'female' })).toBe('Female');
    expect(ageSex({ dob: null, gender: null })).toBe('');
  });

  it('sorts newest first', () => {
    const rows = [{ createdAt: new Date(1) }, { createdAt: new Date(3) }, {}];
    expect(newestFirst(rows).map((r) => r.createdAt?.getTime())).toEqual([3, 1, undefined]);
  });
});
