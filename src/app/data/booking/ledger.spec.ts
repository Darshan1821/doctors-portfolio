import { describe, expect, it } from 'vitest';
import { csvCell, ledgerCsv, ledgerRow, ledgerTotals, monthDays, shiftMonth } from './ledger';
import { Appointment } from './types';

const a = (
  status: Appointment['status'],
  payment: Partial<Appointment['payment']>,
  extra: Partial<Appointment> = {},
) =>
  ({
    id: Math.random().toString(36),
    status,
    date: '2026-12-08',
    start: '10:00',
    patientName: 'Asha',
    locationName: 'Clinic',
    payment: { mode: 'upi', amount: 500, ref: 'AYR-1', utr: null, verifiedAt: null, ...payment },
    refund: null,
    ...extra,
  }) as Appointment;

describe('ledger', () => {
  it('sorts money into received, to check, at clinic and refunds', () => {
    const rows = [
      a('COMPLETED', { verifiedAt: new Date() }),
      a('PAYMENT_SUBMITTED', { utr: '123456789012' }),
      a('COMPLETED', { mode: 'clinic' }),
      a('CONFIRMED', { mode: 'clinic', amount: 300 }),
      a('NO_SHOW', { mode: 'clinic' }),
      a('CANCELLED', { verifiedAt: new Date() }, {
        refund: { status: 'refunded', amount: 500, ref: 'R1', note: null, at: null },
      } as Partial<Appointment>),
      a('EXPIRED', { utr: '1' }, {
        refund: { status: 'pending', amount: 500, ref: null, note: null, at: null },
      } as Partial<Appointment>),
      a('COMPLETED', { mode: 'free', amount: 0 }),
    ].map(ledgerRow);
    expect(rows.map((r) => r.kind)).toEqual([
      'upi-received',
      'upi-to-verify',
      'clinic-collected',
      'clinic-due',
      'none',
      'upi-received',
      'none',
      'free',
    ]);
    expect(ledgerTotals(rows)).toEqual({
      upiReceived: 1000,
      upiToVerify: 500,
      clinicCollected: 500,
      clinicDue: 300,
      refundsDue: 500,
      refunded: 500,
      net: 1000,
      visits: 3,
    });
  });

  it('builds month dates and moves between months', () => {
    expect(monthDays('2026-02')).toHaveLength(28);
    expect(monthDays('2028-02').at(-1)).toBe('2028-02-29');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });

  it('writes spreadsheet-safe CSV', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('-5')).toBe(`"'-5"`);
    expect(csvCell(500)).toBe('"500"');
    const csv = ledgerCsv([
      ledgerRow(a('COMPLETED', { verifiedAt: new Date('2026-12-08T05:00:00Z') })),
    ]);
    expect(csv.startsWith('﻿"Date"')).toBe(true);
    expect(csv).toContain('"UPI received"');
    expect(csv.trim().split('\r\n')).toHaveLength(2);
  });
});
