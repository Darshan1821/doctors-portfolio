import { ClinicTiming, SiteSettings } from './models';

/**
 * Fallbacks for `settings/site` (admin-editable in P8). The values match what the
 * current public site already shows.
 */
export const SITE_DEFAULTS = {
  brand: 'Dr. Shreya Patel',
  heroTitle: 'Holistic healing through Ayurveda',
  heroSubtitle:
    'Personalised Ayurvedic consultations and classical Panchakarma in Rajkot: treating the root cause, not just the symptoms.',
  phone: '+91 99746 67545',
  whatsapp: '919974667545',
  socials: {
    instagram: 'https://www.instagram.com/ayur_s.h.r.e.e',
    linkedin: 'https://www.linkedin.com/in/vd-shreya-patel-46a857228/',
  },
} as const;

export type ResolvedSiteSettings = Omit<SiteSettings, 'socials'> & {
  heroTitle: string;
  heroSubtitle: string;
  phone: string;
  whatsapp: string;
  socials: NonNullable<SiteSettings['socials']>;
};

export function resolveSettings(saved: SiteSettings | undefined): ResolvedSiteSettings {
  return {
    ...saved,
    heroTitle: saved?.heroTitle || SITE_DEFAULTS.heroTitle,
    heroSubtitle: saved?.heroSubtitle || SITE_DEFAULTS.heroSubtitle,
    phone: saved?.phone || SITE_DEFAULTS.phone,
    whatsapp: (saved?.whatsapp || SITE_DEFAULTS.whatsapp).replace(/\D/g, ''),
    // Admin saves empty links as null: those fall back to the defaults too.
    socials: {
      ...SITE_DEFAULTS.socials,
      ...Object.fromEntries(Object.entries(saved?.socials ?? {}).filter(([, v]) => !!v)),
    },
  };
}

/** Free click-to-chat (PRD §6.5, tier W1). */
export const whatsappUrl = (
  number: string,
  text = 'Hello, I would like to know more about your treatments.',
) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

/** Legacy records sometimes store phone numbers as numbers, so accept both. */
export const telUrl = (phone: string | number | null | undefined) =>
  `tel:${String(phone ?? '').replace(/[^+\d]/g, '')}`;

export const mapsUrl = (lat: number | string, lng: number | string) =>
  `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

export const timingText = (t: ClinicTiming): string =>
  t.from && t.to ? `${t.from} – ${t.to}` : (t.from ?? t.to ?? '');

/**
 * Profile copy for doctors whose document has no bio/photo yet (legacy data).
 * Keyed by doctor document ID; removed once doctors edit their own profile (P6).
 */
export const DOCTOR_FALLBACKS: Record<
  string,
  { bio: string; photo?: 'doctor'; focus?: { label: string; image: 'liver' | 'bone' }[] }
> = {
  // Dr. Shreya (legacy doctor record)
  MvOGfleCmEC6QfHIis9H: {
    bio:
      'Devoted to redefining modern healing through the precision science of Ayurveda. ' +
      'Trained at the Institute of Teaching and Research in Ayurveda, Jamnagar, her practice follows a ' +
      'less-medicine, more-healing philosophy: curing disease at its root through structured ' +
      'Panchakarma rather than prolonged drug dependence.',
    photo: 'doctor',
    focus: [
      { label: 'Liver health', image: 'liver' },
      { label: 'Musculoskeletal diseases', image: 'bone' },
    ],
  },
};
