export interface Faq {
  id: string;
  question: string;
  answer: string;
  active: boolean;
  order?: number;
  authorUid?: string;
}

export interface Blog {
  id: string;
  title: string;
  slug?: string;
  excerpt?: string;
  details: string;
  coverImageUrl?: string;
  tags: string[];
  createdAt: Date;
  status: boolean;
  authorUid?: string;
}

/** Public, PII-free testimonial (created when a doctor/admin approves feedback). */
export interface Testimonial {
  id: string;
  displayName: string;
  ratings: number;
  details: string;
  doctorName?: string;
  clinicName?: string;
  publishedAt?: Date;
  published: boolean;
}

/** Public enquiry (`queries`). Must match the create rule's key list exactly. */
export interface QueryInput {
  patientName: string;
  patientEmail: string;
  patientMobileNo: string;
  message: string;
  /** "Ask the doctor": routes the enquiry to that doctor (PRD HERO-7). */
  doctorId?: string;
}
