import { beforeEach, describe, expect, it } from 'vitest';
import { clearOfflineRx, keepOfflineRx, offlineRx } from './offline-rx';
import { Prescription } from './rx';

const rx = (id: string, date: string, extra: Partial<Prescription> = {}) =>
  ({
    id,
    date,
    status: 'final',
    layout: {},
    finalizedAt: new Date(`${date}T10:00:00Z`),
    ...extra,
  }) as unknown as Prescription;

describe('offline prescription', () => {
  beforeEach(() => localStorage.clear());

  it('keeps only the newest final prescription per account', () => {
    keepOfflineRx('u1', rx('a', '2026-11-01'));
    keepOfflineRx('u1', rx('b', '2026-10-01'));
    expect(offlineRx('u1')?.id).toBe('a');
    keepOfflineRx('u1', rx('c', '2026-12-01'));
    expect(offlineRx('u1')?.id).toBe('c');
    expect(offlineRx('u1')?.finalizedAt).toBeInstanceOf(Date);
    keepOfflineRx('u1', rx('d', '2026-12-05', { status: 'draft' } as Partial<Prescription>));
    keepOfflineRx('u1', rx('e', '2026-12-06', { supersededBy: 'f' }));
    expect(offlineRx('u1')?.id).toBe('c');
    expect(offlineRx('u2')).toBeNull();
  });

  it('is removed on sign-out', () => {
    keepOfflineRx('u1', rx('a', '2026-11-01'));
    localStorage.setItem('other', '1');
    clearOfflineRx();
    expect(offlineRx('u1')).toBeNull();
    expect(localStorage.getItem('other')).toBe('1');
  });
});
