/** Public doctor profile: `doctors/{uid}`. No personal/contact PII here (PRD §8.3). */
export interface DoctorProfile {
  id: string;
  /** Sign-in account of the doctor (equals `id` for doctors who applied in-app). */
  uid?: string;
  firstName: string;
  lastName: string;
  slug?: string;
  /** Slugs used before a rename; `/doctors/<old>` redirects to the current one. */
  previousSlugs?: string[];
  photoUrl?: string;
  bio?: string;
  qualifications?: string[];
  designation?: string;
  experienceYears?: number;
  patientsTreated?: number;
  specializations?: string[];
  languages?: string[];
  registration?: { number: string; council: string };
  clinicIds: string[];
  treatmentIds?: string[];
  fees?: Record<string, number>;
  /** Per-treatment note the doctor adds (e.g. duration or what to expect). */
  treatmentNotes?: Record<string, string>;
  published?: boolean;
  /** Legacy field from the old admin portal (true = active). */
  status: boolean;
}

export const doctorDisplayName = (d: Pick<DoctorProfile, 'firstName' | 'lastName'>): string =>
  `Dr. ${d.firstName} ${d.lastName}`.trim();

/**
 * Shape written by the legacy admin portal. It mixes public fields with personal
 * contact details and date of birth; only the public fields are mapped (PRD §8.3).
 * The legacy document is replaced by the split public/private model in P4.
 */
export interface LegacyDoctorDoc {
  id: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  status: boolean;
  clinicIds?: string[];
  professionalDetails?: {
    designation?: string;
    experience?: number;
    specialization?: string;
    patientsTreated?: number;
  };
}

/** Maps either the new or the legacy document to the public profile. Drops everything else. */
export function toDoctorProfile(raw: LegacyDoctorDoc & Partial<DoctorProfile>): DoctorProfile {
  const pro = raw.professionalDetails ?? {};
  const specializations =
    raw.specializations ??
    (pro.specialization
      ? pro.specialization
          .split(/[,;]/)
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined);
  return {
    id: raw.id,
    uid: raw.uid,
    firstName: raw.firstName,
    lastName: raw.lastName,
    slug: raw.slug,
    previousSlugs: raw.previousSlugs,
    photoUrl: raw.photoUrl,
    bio: raw.bio,
    qualifications: raw.qualifications,
    designation: raw.designation ?? pro.designation,
    experienceYears: raw.experienceYears ?? pro.experience,
    patientsTreated: raw.patientsTreated ?? pro.patientsTreated,
    specializations,
    languages: raw.languages,
    registration: raw.registration,
    clinicIds: raw.clinicIds ?? [],
    treatmentIds: raw.treatmentIds,
    fees: raw.fees,
    treatmentNotes: raw.treatmentNotes,
    published: raw.published,
    status: raw.status,
  };
}

export const doctorSlug = (d: Pick<DoctorProfile, 'slug' | 'firstName' | 'lastName'>): string =>
  d.slug?.trim() ||
  `${d.firstName} ${d.lastName}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
