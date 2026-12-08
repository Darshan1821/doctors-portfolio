/** Public catalogue managed by admin (PRD §8.3). */

export interface Clinic {
  id: string;
  name: string;
  slug?: string;
  status: boolean;
  location: {
    address: string;
    city?: string;
    state?: string;
    latitude: number;
    longitude: number;
  };
  timings: ClinicTiming[];
  phone?: string;
  photoUrls?: string[];
  /** Google Business Profile "write a review" link, offered after feedback on a visit here. */
  reviewUrl?: string | null;
}

export interface ClinicTiming {
  label: string;
  from?: string;
  to?: string;
}

/** `clinics/{id}/holidays/{yyyy-MM-dd}`: the clinic is closed for every doctor that day. */
export interface ClinicHoliday {
  /** The date, `yyyy-MM-dd` (India). */
  id: string;
  name: string;
}

export interface TreatmentCategory {
  id: string;
  name: string;
  slug?: string;
  details: string;
  status: boolean;
  imageUrl?: string;
}

export interface Treatment {
  id: string;
  name: string;
  slug?: string;
  details: string;
  categoryId: string;
  categoryName?: string;
  status: boolean;
  imageUrl?: string;
}

export interface SiteSettings {
  heroTitle?: string;
  heroSubtitle?: string;
  featuredDoctorId?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  socials?: { instagram?: string; facebook?: string; youtube?: string; linkedin?: string };
  announcement?: { text: string; active: boolean };
  /** Google review link for online consultations (and clinics without their own). */
  reviewUrl?: string;
}
