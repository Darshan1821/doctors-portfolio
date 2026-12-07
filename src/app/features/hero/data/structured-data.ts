import {
  Blog,
  Clinic,
  DoctorProfile,
  Faq,
  Treatment,
  doctorDisplayName,
  doctorSlug,
} from '../../../data/models';
import { Crumb } from '../ui/page-header';
import { ResolvedSiteSettings } from '../../../data/site-content';

/** schema.org builders for the hero pages (PRD HERO-10). `abs` makes absolute URLs. */
type Abs = (path: string) => string;

export const clinicLd = (c: Clinic, s: ResolvedSiteSettings, abs: Abs) => ({
  '@type': 'MedicalClinic',
  '@id': abs(`/clinics#${c.id}`),
  name: c.name,
  url: abs('/clinics'),
  telephone: s.phone,
  medicalSpecialty: 'Ayurveda',
  address: {
    '@type': 'PostalAddress',
    streetAddress: c.location.address,
    addressLocality: c.location.city,
    addressRegion: c.location.state,
    addressCountry: 'IN',
  },
  geo: {
    '@type': 'GeoCoordinates',
    latitude: c.location.latitude,
    longitude: c.location.longitude,
  },
});

export const physicianLd = (
  d: DoctorProfile,
  clinics: Clinic[],
  s: ResolvedSiteSettings,
  abs: Abs,
  bio?: string,
) => ({
  '@type': 'Physician',
  '@id': abs(`/doctors/${doctorSlug(d)}`),
  name: doctorDisplayName(d),
  url: abs(`/doctors/${doctorSlug(d)}`),
  description: bio,
  medicalSpecialty: 'Ayurveda',
  jobTitle: d.designation,
  telephone: s.phone,
  sameAs: [s.socials.instagram, s.socials.linkedin].filter(Boolean),
  hospitalAffiliation: clinics
    .filter((c) => d.clinicIds.includes(c.id))
    .map((c) => ({ '@id': abs(`/clinics#${c.id}`), '@type': 'MedicalClinic', name: c.name })),
});

export const procedureLd = (t: Treatment, path: string, abs: Abs) => ({
  '@type': 'MedicalTherapy',
  name: t.name,
  description: t.details,
  url: abs(path),
  relevantSpecialty: 'Ayurveda',
});

export const faqLd = (faqs: Faq[]) => ({
  '@type': 'FAQPage',
  mainEntity: faqs.map((f) => ({
    '@type': 'Question',
    name: f.question,
    acceptedAnswer: { '@type': 'Answer', text: f.answer },
  })),
});

export const blogPostingLd = (b: Blog, abs: Abs) => ({
  '@type': 'BlogPosting',
  headline: b.title,
  description: b.excerpt,
  datePublished: new Date(b.createdAt).toISOString(),
  url: abs(`/blog/${b.slug}`),
  image: b.coverImageUrl,
  keywords: b.tags?.join(', '),
});

export const breadcrumbLd = (crumbs: Crumb[], abs: Abs) => ({
  '@type': 'BreadcrumbList',
  itemListElement: crumbs.map((c, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name: c.label,
    ...(c.link ? { item: abs(c.link) } : {}),
  })),
});

/** Plain-text excerpt for meta descriptions. */
export const excerpt = (text: string | undefined, max = 155): string => {
  const clean = (text ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
};
