/**
 * Clinical records (PRD §6.2 DOC-20…27, §8.3). Read by the patient and by doctors
 * with a care link; never by the admin. Reports and care links are written by the
 * Worker; clinical notes by the doctor (own only).
 */

/** `careLinks/{doctorUid}_{patientId}`: the doctor's patient list, one query. */
export interface CareLink {
  id: string;
  doctorUid: string;
  patientId: string;
  patientName: string;
  patientPhone?: string | null;
  /** Date (yyyy-MM-dd) of the latest booking that created or refreshed the link. */
  lastBookedDate?: string;
  source: 'booking' | 'walk-in';
  updatedAt?: Date;
}

/** PAT-3, filled in by the patient; shown to treating doctors. */
export interface HealthProfile {
  allergies?: string | null;
  conditions?: string | null;
  medicines?: string | null;
  lifestyle?: string | null;
}

/** `patients/{id}`: the person whose records these are (may have no account yet). */
export interface PatientRecord {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  dob?: string | null;
  gender?: 'female' | 'male' | 'other' | null;
  city?: string | null;
  accountUid?: string | null;
  ownerUid?: string | null;
  healthProfile?: HealthProfile | null;
  prakriti?: string | null;
  /** Self-assessed by the patient's quiz (PAT-5). */
  prakritiQuiz?: { vata: number; pitta: number; kapha: number } | null;
}

/** `reports/{id}` (id = the private file's id; open it with `GET /files/{fileId}`). */
export interface Report {
  id: string;
  patientId: string;
  patientAccountUid: string | null;
  appointmentId: string | null;
  fileId: string;
  title: string | null;
  name: string;
  type: string;
  size: number;
  uploadedBy: 'doctor' | 'patient';
  uploadedByUid: string;
  createdAt?: Date;
}

/** `clinicalNotes/{id}`: private to the doctor who wrote it (DOC-27). */
export interface ClinicalNote {
  id: string;
  doctorUid: string;
  patientId: string;
  text: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export const REPORT_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
export const MAX_REPORT_BYTES = 10 * 1024 * 1024;

/** Whole years from a yyyy-MM-dd birth date, or null. */
export function ageFrom(dob: string | null | undefined, today = new Date()): number | null {
  if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
  const [y, m, d] = dob.split('-').map(Number);
  let age = today.getFullYear() - y;
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age--;
  return age >= 0 && age < 130 ? age : null;
}

/** "34 y · Female", "Female", or "". */
export function ageSex(p: Pick<PatientRecord, 'dob' | 'gender'> | null | undefined): string {
  const age = ageFrom(p?.dob);
  const sex = p?.gender ? p.gender[0].toUpperCase() + p.gender.slice(1) : '';
  return [age === null ? '' : `${age} y`, sex].filter(Boolean).join(' · ');
}

/** Newest first by `createdAt` (Firestore Timestamp or Date). */
export function newestFirst<T extends { createdAt?: unknown }>(rows: T[]): T[] {
  const t = (v: unknown) =>
    v instanceof Date ? v.getTime() : ((v as { toMillis?: () => number })?.toMillis?.() ?? 0);
  return [...rows].sort((a, b) => t(b.createdAt) - t(a.createdAt));
}

/**
 * The sign-in that sees a patient's records: their own account, or for a family
 * member without one (PAT-2), the account holder who added them.
 */
export function viewerUid(p: {
  accountUid?: string | null;
  ownerUid?: string | null;
}): string | null {
  return p.accountUid || p.ownerUid || null;
}
