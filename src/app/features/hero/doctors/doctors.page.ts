import { Component, inject } from '@angular/core';
import { RevealDirective } from '../../../shared/motion/reveal.directive';
import { Seo } from '../../../shared/seo/seo';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Skeleton } from '../../../shared/ui/skeleton';
import { HeroData } from '../data/hero-data';
import { breadcrumbLd } from '../data/structured-data';
import { DoctorCard } from '../ui/doctor-card';
import { Crumb, PageHeader } from '../ui/page-header';
import { PageCta } from '../ui/page-cta';

/** `/doctors` (HERO-3). */
@Component({
  selector: 'app-doctors-page',
  imports: [RevealDirective, EmptyState, Skeleton, DoctorCard, PageHeader, PageCta],
  template: `
    <app-page-header
      eyebrow="Our team"
      title="Doctors"
      lead="Qualified Ayurvedic physicians, each practising classical, evidence-informed Ayurveda."
      [crumbs]="crumbs"
    />
    <div class="mx-auto max-w-6xl px-4 py-14">
      @if (doctors.isLoading()) {
        <app-skeleton [rows]="3" label="Loading doctors" />
      } @else if (doctors.error()) {
        <app-empty-state tone="error" title="Doctors are unavailable right now" />
      } @else {
        <ul class="m-0 grid list-none gap-6 p-0 sm:grid-cols-2 lg:grid-cols-3">
          @for (d of doctors.value(); track d.id; let i = $index) {
            <li appReveal [revealDelay]="(i % 3) * 80">
              <app-doctor-card [doctor]="d" [headingLevel]="2" />
            </li>
          } @empty {
            <li class="col-span-full"><app-empty-state title="Doctor profiles coming soon" /></li>
          }
        </ul>
      }
    </div>
    <app-page-cta />
  `,
})
export class DoctorsPage {
  protected readonly doctors = inject(HeroData).doctors();
  protected readonly crumbs: Crumb[] = [{ label: 'Home', link: '/' }, { label: 'Doctors' }];

  constructor() {
    const seo = inject(Seo);
    seo.set({
      title: 'Ayurvedic doctors',
      description:
        'Meet our Ayurvedic doctors in Rajkot: qualifications, experience, clinics and treatments.',
      path: '/doctors',
      jsonLd: breadcrumbLd(this.crumbs, (p) => seo.absolute(p)),
    });
  }
}
