import { Component, effect, inject } from '@angular/core';
import { Seo } from '../../../shared/seo/seo';
import { HeroData, doctorBio } from '../data/hero-data';
import { clinicLd, physicianLd } from '../data/structured-data';
import { AboutDoctor } from './sections/about-doctor';
import { ClinicsSection } from './sections/clinics-section';
import { ContactSection } from './sections/contact-section';
import { HeroBanner } from './sections/hero-banner';
import { HowItWorks } from './sections/how-it-works';
import { Philosophy } from './sections/philosophy';
import { TestimonialsSection } from './sections/testimonials-section';
import { TreatmentsSection } from './sections/treatments-section';

@Component({
  selector: 'app-home-page',
  imports: [
    HeroBanner,
    AboutDoctor,
    Philosophy,
    TreatmentsSection,
    HowItWorks,
    ClinicsSection,
    TestimonialsSection,
    ContactSection,
  ],
  template: `
    <app-hero-banner />
    <app-about-doctor />
    <app-philosophy />
    <app-treatments-section />
    <app-how-it-works />
    <app-clinics-section />
    <app-testimonials-section />
    <app-contact-section />
  `,
})
export class HomePage {
  constructor() {
    const seo = inject(Seo);
    const data = inject(HeroData);
    const clinics = data.clinics();
    effect(() => {
      const s = data.settings();
      const doctor = data.featuredDoctor();
      const abs = (p: string) => seo.absolute(p);
      const list = clinics.value() ?? [];
      seo.set({
        title: 'Dr. Shreya Patel · Ayurveda & Panchakarma in Rajkot',
        description:
          'Authentic Ayurvedic consultations and classical Panchakarma in Rajkot. Book an appointment, explore treatments and find our clinics.',
        path: '/',
        jsonLd: [
          { '@type': 'WebSite', name: 'Dr. Shreya Patel · Ayurveda', url: abs('/') },
          ...(doctor ? [physicianLd(doctor, list, s, abs, doctorBio(doctor))] : []),
          ...list.map((c) => clinicLd(c, s, abs)),
        ],
      });
    });
  }
}
