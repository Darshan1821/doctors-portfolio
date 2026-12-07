export type ApplicationStatus = 'pending' | 'approved' | 'rejected';

/** `doctorApplications/{uid}` as the applicant sees it. */
export interface MyApplication {
  id: string;
  firstName: string;
  lastName: string;
  phone?: string;
  designation?: string;
  qualifications?: string[];
  specializations?: string[];
  experienceYears?: number;
  registration?: { number?: string; council?: string };
  certificateFileId?: string;
  status: ApplicationStatus;
  reviewNote?: string | null;
  submittedAt?: Date;
}

/** Body of `POST /doctor/application`. */
export interface ApplicationInput {
  firstName: string;
  lastName: string;
  phone: string;
  designation: string;
  qualifications: string[];
  specializations: string[];
  experienceYears: number;
  registrationNumber: string;
  council: string;
  certificateFileId: string;
}

/** One opening window, `HH:mm` 24-hour. */
export interface Session {
  from: string;
  to: string;
}

/** `doctors/{uid}/schedules/{clinicId|online}` (PRD DOC-10). Day 0 = Sunday. */
export interface WeeklySchedule {
  id: string;
  /** `clinic` for an in-person clinic, `online` for video consults. */
  kind: 'clinic' | 'online';
  days: Record<'0' | '1' | '2' | '3' | '4' | '5' | '6', Session[]>;
  slotMinutes: number;
  bufferMinutes: number;
  active: boolean;
}

/** `doctors/{uid}/leaves/{id}` (PRD DOC-11). Dates are `yyyy-MM-dd` (IST), inclusive. */
export interface Leave {
  id: string;
  from: string;
  to: string;
  /** Empty means all locations. */
  locationIds?: string[];
  /** Optional part-day block, `HH:mm`. */
  startTime?: string | null;
  endTime?: string | null;
  reason?: string;
}

/** `doctors/{uid}/private/settings` (PRD DOC-6, DOC-7). Never public. */
export interface DoctorSettings {
  upiId?: string;
  payeeName?: string;
  qrImageUrl?: string | null;
  paymentWindowMinutes: number;
  bookingHorizonDays: number;
  minLeadHours: number;
  cancelCutoffHours: number;
  /** Per clinic: pay at the clinic allowed (otherwise UPI prepayment is required). */
  payAtClinic: Record<string, boolean>;
  onlinePrepay: boolean;
}

export const DEFAULT_SETTINGS: DoctorSettings = {
  paymentWindowMinutes: 30,
  bookingHorizonDays: 30,
  minLeadHours: 2,
  cancelCutoffHours: 4,
  payAtClinic: {},
  onlinePrepay: true,
};

export type QuestionStatus = 'pending' | 'in progress' | 'resolved';

/** An "Ask the doctor" enquiry addressed to this doctor (`queries`, `doctorUid == uid`). */
export interface Question {
  id: string;
  patientName: string;
  patientEmail: string;
  /** Legacy documents may hold a number. */
  patientMobileNo: string | number;
  message: string;
  status: QuestionStatus;
  reply?: string;
  createdAt?: Date;
}
