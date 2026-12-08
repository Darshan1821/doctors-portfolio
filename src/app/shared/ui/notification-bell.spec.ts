import { describe, expect, it } from 'vitest';
import { ago } from './notification-bell';

describe('ago', () => {
  const now = new Date('2026-12-08T10:00:00Z');
  const before = (ms: number) => new Date(now.getTime() - ms);
  it('reads naturally', () => {
    expect(ago(before(20_000), now)).toBe('Just now');
    expect(ago(before(5 * 60_000), now)).toBe('5 min ago');
    expect(ago(before(3 * 3_600_000), now)).toBe('3 h ago');
    expect(ago(before(30 * 3_600_000), now)).toBe('Yesterday');
    expect(ago(before(5 * 86_400_000), now)).toBe('3 Dec');
    expect(ago(undefined, now)).toBe('');
  });
});
