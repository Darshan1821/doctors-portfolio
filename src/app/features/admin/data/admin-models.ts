/** Admin-side shapes (fields match the Worker and the legacy admin portal). */

export type ApplicationStatus = 'pending' | 'approved' | 'rejected';

/** `doctorApplications/{uid}` (PRD §6.3), written by the applicant in P6. */
export interface DoctorApplication {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  designation?: string;
  qualifications?: string[];
  specializations?: string[];
  experienceYears?: number;
  registration?: { number?: string; council?: string };
  certificateFileId?: string;
  resubmitted?: boolean;
  status: ApplicationStatus;
  reviewNote?: string | null;
  submittedAt?: Date;
  reviewedAt?: Date;
}

export type QueryStatus = 'pending' | 'in progress' | 'resolved';

/** `queries/{id}`: the legacy admin portal uses the same status words. */
export interface AdminQuery {
  id: string;
  type?: 'general' | 'doctor';
  patientName: string;
  patientEmail: string;
  /** Legacy documents may hold a number. */
  patientMobileNo: string | number;
  message: string;
  doctorId?: string;
  status: QueryStatus;
  createdAt?: Date;
}

export type AppFeedbackStatus = 'new' | 'reviewed' | 'done';

export interface AppFeedback {
  id: string;
  message: string;
  page?: string | null;
  userUid?: string | null;
  status: AppFeedbackStatus;
  createdAt?: Date;
}

export interface AdminUser {
  uid: string;
  email: string | null;
  name: string | null;
  photoUrl: string | null;
  disabled: boolean;
  createdAt: string | null;
  lastLoginAt: string | null;
  admin: boolean;
  doctor: boolean;
}

export interface AuditEntry {
  id: string;
  actorUid: string;
  actorEmail?: string | null;
  action: string;
  targetType: string;
  targetId: string;
  targetLabel?: string | null;
  details?: Record<string, unknown>;
  at?: Date;
}
