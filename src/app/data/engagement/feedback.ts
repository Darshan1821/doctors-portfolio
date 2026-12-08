/**
 * Visit feedback (PAT-36, DOC-31, HERO-8). One per completed appointment, stored
 * at `feedback/{appointmentId}` by the Worker. With the patient's consent the
 * doctor can publish it as a testimonial (`testimonials/{appointmentId}`), shown
 * on the public site with the first name and last initial only.
 */
export type TestimonialStatus = 'none' | 'published' | 'hidden';

export interface VisitFeedback {
  id: string;
  appointmentId: string;
  doctorId: string;
  doctorUid: string;
  doctorName: string;
  patientId: string;
  patientAccountUid: string;
  patientName: string;
  location: string;
  locationName: string;
  /** Visit date, yyyy-MM-dd. */
  date: string;
  rating: number;
  text: string;
  /** The patient agreed to show this on the website. */
  publishConsent: boolean;
  doctorReply: string | null;
  repliedAt: Date | null;
  testimonialStatus: TestimonialStatus;
  createdAt?: Date;
  updatedAt?: Date;
}

export const FEEDBACK_TEXT_MAX = 2000;
export const FEEDBACK_REPLY_MAX = 1000;
/** Feedback is accepted for this long after the visit. */
export const FEEDBACK_WINDOW_DAYS = 90;

/** "Asha Mehta" → "Asha M."; single names stay as they are. */
export function publicName(full: string): string {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'Patient';
  const first = parts[0];
  const last = parts.length > 1 ? parts[parts.length - 1] : '';
  return last ? `${first} ${last[0].toUpperCase()}.` : first;
}

export const RATING_WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'] as const;
