import { Appointment, PaymentMode } from './types';

/**
 * Payments ledger (DOC-41). Money is never moved by the platform: UPI payments
 * are checked by the doctor, clinic payments are taken at the desk, refunds are
 * sent by the doctor and recorded. This turns a month of appointments into those
 * categories and a CSV for the accountant.
 */
export type LedgerKind =
  'upi-received' | 'upi-to-verify' | 'clinic-collected' | 'clinic-due' | 'free' | 'none';

export interface LedgerRow {
  a: Appointment;
  kind: LedgerKind;
  /** Money in, in rupees (0 when nothing was or will be received). */
  amount: number;
  refundDue: number;
  refunded: number;
}

export interface LedgerTotals {
  upiReceived: number;
  upiToVerify: number;
  clinicCollected: number;
  clinicDue: number;
  refundsDue: number;
  refunded: number;
  /** Received (UPI checked + clinic collected) minus refunds sent. */
  net: number;
  visits: number;
}

const COUNTED = new Set([
  'CONFIRMED',
  'CHECKED_IN',
  'COMPLETED',
  'RESCHEDULE_REQUESTED',
  'NO_SHOW',
]);

export function ledgerRow(a: Appointment): LedgerRow {
  const amount = Math.max(0, a.payment?.amount ?? 0);
  const mode: PaymentMode = a.payment?.mode ?? 'free';
  const refundDue = a.refund?.status === 'pending' ? (a.refund.amount ?? 0) : 0;
  const refunded = a.refund?.status === 'refunded' ? (a.refund.amount ?? 0) : 0;
  let kind: LedgerKind = 'none';
  if (mode === 'free' || amount === 0) kind = 'free';
  else if (mode === 'upi') {
    if (a.payment.verifiedAt) kind = 'upi-received';
    else if (a.status === 'PAYMENT_SUBMITTED') kind = 'upi-to-verify';
  } else if (mode === 'clinic') {
    // The desk takes the money; the platform has no record of it. A completed
    // visit is assumed paid; an upcoming one is still due.
    if (a.status === 'COMPLETED') kind = 'clinic-collected';
    else if (COUNTED.has(a.status) && a.status !== 'NO_SHOW') kind = 'clinic-due';
  }
  const counts = kind === 'upi-received' || kind === 'clinic-collected';
  return {
    a,
    kind,
    amount: counts || kind === 'upi-to-verify' || kind === 'clinic-due' ? amount : 0,
    refundDue,
    refunded,
  };
}

export function ledgerTotals(rows: LedgerRow[]): LedgerTotals {
  const sum = (k: LedgerKind) => rows.filter((r) => r.kind === k).reduce((s, r) => s + r.amount, 0);
  const t = {
    upiReceived: sum('upi-received'),
    upiToVerify: sum('upi-to-verify'),
    clinicCollected: sum('clinic-collected'),
    clinicDue: sum('clinic-due'),
    refundsDue: rows.reduce((s, r) => s + r.refundDue, 0),
    refunded: rows.reduce((s, r) => s + r.refunded, 0),
    net: 0,
    visits: rows.filter((r) => r.a.status === 'COMPLETED').length,
  };
  t.net = t.upiReceived + t.clinicCollected - t.refunded;
  return t;
}

/** Every date of a `yyyy-MM` month, as `yyyy-MM-dd`. */
export function monthDays(month: string): string[] {
  const [y, m] = month.split('-').map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export const KIND_LABEL: Record<LedgerKind, string> = {
  'upi-received': 'UPI received',
  'upi-to-verify': 'UPI to check',
  'clinic-collected': 'At clinic (visit done)',
  'clinic-due': 'At clinic (due)',
  free: 'Free',
  none: '—',
};

/**
 * A spreadsheet-safe cell: quoted, and a leading = + - @ (a formula in Excel or
 * Sheets) neutralised with an apostrophe, since patient names are free text.
 */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : '');

export function ledgerCsv(rows: LedgerRow[]): string {
  const head = [
    'Date',
    'Time',
    'Patient',
    'Place',
    'Visit status',
    'Payment',
    'Amount (INR)',
    'Category',
    'Payment note',
    'UTR',
    'Checked at',
    'Refund status',
    'Refund (INR)',
    'Refund reference',
  ];
  const lines = rows.map(({ a, kind }) =>
    [
      a.date,
      a.start,
      a.patientName,
      a.locationName,
      a.status,
      a.payment?.mode ?? '',
      a.payment?.amount ?? 0,
      KIND_LABEL[kind],
      a.payment?.ref ?? '',
      a.payment?.utr ?? '',
      iso(a.payment?.verifiedAt),
      a.refund?.status ?? '',
      a.refund?.amount ?? '',
      a.refund?.ref ?? '',
    ]
      .map(csvCell)
      .join(','),
  );
  // BOM so Excel reads ₹ and Indian names as UTF-8.
  return '﻿' + [head.map(csvCell).join(','), ...lines].join('\r\n') + '\r\n';
}
