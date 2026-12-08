/**
 * Appointment records (PRD §6.1, §8.3), shared by the browser and the Worker.
 * Only the Worker writes appointments and slot locks; the browser reads them.
 */

export type AppointmentStatus =
  | 'HELD'
  | 'REQUESTED'
  | 'PAYMENT_SUBMITTED'
  | 'CONFIRMED'
  | 'RESCHEDULE_REQUESTED'
  | 'CHECKED_IN'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'NO_SHOW';

/** Statuses that keep the slot taken. */
export const ACTIVE_STATUSES: AppointmentStatus[] = [
  'HELD',
  'REQUESTED',
  'PAYMENT_SUBMITTED',
  'CONFIRMED',
  'RESCHEDULE_REQUESTED',
  'CHECKED_IN',
];

/** Waiting on the doctor (the requests inbox). */
export const NEEDS_DOCTOR: AppointmentStatus[] = [
  'REQUESTED',
  'PAYMENT_SUBMITTED',
  'RESCHEDULE_REQUESTED',
];

export type ConsultType = 'new' | 'follow-up' | 'therapy';
export const CONSULT_TYPES: Record<ConsultType, string> = {
  new: 'New consultation',
  'follow-up': 'Follow-up',
  therapy: 'Therapy session',
};

/** `upi`: paid to the doctor's UPI before confirming; `clinic`: paid at the visit; `free`: no fee. */
export type PaymentMode = 'upi' | 'clinic' | 'free';

export interface Payment {
  mode: PaymentMode;
  /** Whole rupees. */
  amount: number;
  /** Reference the patient puts in the UPI note, e.g. `AYR-7K3Q9P`. */
  ref: string;
  utr?: string | null;
  screenshotFileId?: string | null;
  submittedAt?: Date | null;
  verifiedAt?: Date | null;
}

export type RefundStatus = 'pending' | 'refunded';

export interface Refund {
  status: RefundStatus;
  amount: number;
  ref?: string | null;
  note?: string | null;
  at?: Date | null;
}

/** A patient's request to move a confirmed appointment (PAT-16); the original stands until decided. */
export interface RescheduleRequest {
  date: string;
  start: string;
  end: string;
  startAt: Date;
  lockId: string;
  requestedAt: Date;
  /** Lapses (original time stands) at the earlier slot's cut-off. */
  expiresAt: Date;
}

export interface Appointment {
  id: string;
  /** Public profile id (`doctors/{id}`) and the doctor's sign-in account. */
  doctorId: string;
  doctorUid: string;
  doctorName: string;
  patientId: string;
  /** Null for walk-ins without an account (they can claim the record later). */
  patientAccountUid: string | null;
  patientName: string;
  patientPhone?: string | null;
  patientEmail?: string | null;
  /** Clinic id, or `online`. */
  location: string;
  locationName: string;
  date: string;
  start: string;
  end: string;
  startAt: Date;
  endAt: Date;
  type: ConsultType;
  /** The patient's reason for the visit (short): the chief complaint (PAT-4). */
  note?: string | null;
  /** Pre-consultation intake (PAT-4), optional. */
  intake?: { duration: string | null; priorTreatment: string | null } | null;
  status: AppointmentStatus;
  lockId: string;
  holdExpiresAt?: Date | null;
  payment: Payment;
  refund?: Refund | null;
  rescheduleCount: number;
  reschedule?: RescheduleRequest | null;
  /** Shown on rejection or cancellation. */
  reason?: string | null;
  cancelledBy?: 'patient' | 'doctor' | null;
  /** Online consultations: the video link (Jitsi or Google Meet, or one the doctor pasted). */
  meetingLink?: string | null;
  /** Clinic calendar event behind a Google Meet link (removed on cancellation). */
  meetingEventId?: string | null;
  source: 'online' | 'walk-in';
  /** Today's queue (DOC-16): arrival, and when the doctor called the patient in. */
  checkedInAt?: Date | null;
  calledAt?: Date | null;
  /** The doctor's latest "running late" notice for this visit. */
  runningLate?: { minutes: number; at: Date } | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface AppointmentEvent {
  id: string;
  at: Date;
  actor: 'patient' | 'doctor' | 'system';
  from: AppointmentStatus | null;
  to: AppointmentStatus;
  note?: string | null;
}

/** Choices for the doctor's "running late" notice, in minutes. */
export const LATE_MINUTES = [10, 15, 20, 30, 45, 60, 90] as const;

/** 12-digit UPI transaction reference (UTR / RRN). */
export const UTR_RE = /^\d{12}$/;

/** Booking policy used until the doctor saves their own (Payments & booking page). */
export const BOOKING_DEFAULTS = {
  paymentWindowMinutes: 30,
  bookingHorizonDays: 30,
  minLeadHours: 2,
  cancelCutoffHours: 4,
  onlinePrepay: true,
};

/** `doctors/{id}/private/settings` as the booking engine reads it. */
export interface BookingSettings {
  upiId?: string | null;
  payeeName?: string | null;
  qrImageUrl?: string | null;
  paymentWindowMinutes: number;
  bookingHorizonDays: number;
  minLeadHours: number;
  cancelCutoffHours: number;
  payAtClinic: Record<string, boolean>;
  onlinePrepay: boolean;
}
