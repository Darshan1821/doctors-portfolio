import { describe, expect, it } from 'vitest';
import { publicName } from './feedback';

describe('publicName', () => {
  it('keeps the first name and the last initial only', () => {
    expect(publicName('Asha Mehta')).toBe('Asha M.');
    expect(publicName('  priya  kumari  shah ')).toBe('priya S.');
    expect(publicName('Ravi')).toBe('Ravi');
    expect(publicName('')).toBe('Patient');
  });
});
