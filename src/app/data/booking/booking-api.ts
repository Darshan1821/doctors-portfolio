import { Service, inject } from '@angular/core';
import { WorkerApi } from '../../core/api/worker-api';
import { AppointmentStatus, ConsultType, Payment, Refund } from './types';

export interface PublicSlot {
  start: string;
  end: string;
  available: boolean;
}

/** What a patient needs to decide before booking (from the doctor's private settings). */
export interface BookingTerms {
  fee: number;
  upi: boolean;
  payAtClinic: boolean;
  paymentWindowMinutes: number;
  bookingHorizonDays: number;
  minLeadHours: number;
  cancelCutoffHours: number;
}

export interface DaySlots {
  date: string;
  slots: PublicSlot[];
  terms: BookingTerms;
}

export interface HoldRequest {
  doctorId: string;
  location: string;
  date: string;
  start: string;
  type: ConsultType;
  note?: string;
  payAt?: 'clinic' | 'upi';
  /** PAT-2: a family member's record id; omitted for the account holder. */
  patientId?: string;
  /** PAT-4 intake. */
  duration?: string;
  priorTreatment?: string;
}

export interface Checkout {
  upiId: string | null;
  payeeName: string;
  qrImageUrl: string | null;
  amount: number;
  ref: string;
  holdExpiresAt: string | null;
  cancelCutoffHours: number;
}

export interface WalkInRequest {
  doctorId: string;
  location: string;
  date: string;
  start: string;
  minutes: number;
  type: ConsultType;
  patientId?: string;
  name?: string;
  phone?: string;
  email?: string;
  amount?: number;
  payAt?: 'clinic' | 'upi';
  note?: string;
}

export const PAYMENT_PROOF_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_PROOF_BYTES = 10 * 1024 * 1024;

/**
 * Every booking change goes through the Worker (ADR-005): it holds the slot locks
 * and enforces the state machine. Reads of appointments go straight to Firestore.
 */
@Service()
export class BookingApi {
  private readonly api = inject(WorkerApi);

  daySlots(doctorId: string, location: string, date: string): Promise<DaySlots> {
    const q = new URLSearchParams({ doctorId, location, date });
    return this.api.get(`/booking/slots?${q}`);
  }

  // Patient
  hold(body: HoldRequest) {
    return this.api.post<{ id: string; status: AppointmentStatus; payment: Payment }>(
      '/booking/hold',
      body,
      { auth: true },
    );
  }
  checkout(id: string): Promise<Checkout> {
    return this.api.get(`/booking/${id}/checkout`, { auth: true });
  }
  policy(id: string): Promise<{ cancelCutoffHours: number }> {
    return this.api.get(`/booking/${id}/policy`, { auth: true });
  }
  uploadProof(id: string, file: File): Promise<{ id: string }> {
    return this.api.upload(`/files?purpose=payment&appointmentId=${encodeURIComponent(id)}`, file);
  }
  submitPayment(id: string, utr: string, screenshotFileId?: string | null) {
    return this.post(id, 'payment', { utr, screenshotFileId: screenshotFileId ?? null });
  }
  requestReschedule(id: string, date: string, start: string) {
    return this.post(id, 'reschedule-request', { date, start });
  }
  cancel(id: string, reason?: string) {
    return this.post<{ refund: Refund | null }>(id, 'cancel', { reason: reason || undefined });
  }

  // Doctor
  confirm(id: string, force = false) {
    return this.post(id, 'confirm', { force });
  }
  reject(id: string, reason: string) {
    return this.post(id, 'reject', { reason });
  }
  decideReschedule(id: string, approve: boolean, reason?: string) {
    return this.post(id, 'reschedule-decision', { approve, reason });
  }
  reschedule(id: string, date: string, start: string) {
    return this.post(id, 'reschedule', { date, start });
  }
  setVisitStatus(id: string, status: 'CHECKED_IN' | 'COMPLETED' | 'NO_SHOW') {
    return this.post(id, 'status', { status });
  }
  /** DOC-16: the doctor calls the patient in (checks them in if needed). */
  callIn(id: string) {
    return this.post(id, 'call', {});
  }
  /** DOC-16: tell everyone still waiting today at `location`. */
  runningLate(location: string, minutes: number) {
    return this.api.post<{ notified: number }>(
      '/booking/running-late',
      { location, minutes },
      { auth: true },
    );
  }
  /** DOC-18: the doctor's own link, or a new generated one when `link` is empty. */
  setMeeting(id: string, link?: string) {
    return this.post<{ id: string; meetingLink: string }>(id, 'meeting', link ? { link } : {});
  }
  markRefunded(id: string, ref: string, note?: string) {
    return this.post(id, 'refund', { ref, note: note || undefined });
  }
  walkIn(body: WalkInRequest) {
    return this.api.post<{ id: string; patientId: string }>('/booking/walk-in', body, {
      auth: true,
    });
  }

  private post<T = { id: string; status: AppointmentStatus }>(
    id: string,
    action: string,
    body: unknown,
  ): Promise<T> {
    return this.api.post<T>(`/booking/${encodeURIComponent(id)}/${action}`, body, { auth: true });
  }
}
