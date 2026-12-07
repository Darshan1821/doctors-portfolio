import { Component, computed, effect, inject } from '@angular/core';
import { doctorDisplayName, doctorSlug } from '../../../data/models';
import { RouterLink } from '@angular/router';
import { RevealDirective } from '../../../shared/motion/reveal.directive';
import { Seo } from '../../../shared/seo/seo';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Skeleton } from '../../../shared/ui/skeleton';
import { HeroData } from '../data/hero-data';
import { breadcrumbLd, clinicLd } from '../data/structured-data';
import { ClinicCard } from '../ui/clinic-card';
import { Crumb, PageHeader } from '../ui/page-header';
import { PageCta } from '../ui/page-cta';

/** `/clinics` (HERO-4): address, timings, directions and the doctors who consult there. */
@Component({
  selector: 'app-clinics-page',
  imports: [RouterLink, RevealDirective, EmptyState, Skeleton, ClinicCard, PageHeader, PageCta],
  template: `
    <app-page-header
      background="clinic-bg"
      eyebrow="Visit us"
      title="Our clinics"
      lead="Consultations and therapies across Rajkot. Check the timings and get directions below."
      [crumbs]="crumbs"
    />
    <div class="mx-auto max-w-6xl px-4 py-14">
      @if (clinics.isLoading()) {
        <app-skeleton [rows]="3" label="Loading clinics" />
      } @else if (clinics.error()) {
        <app-empty-state tone="error" title="Clinics are unavailable right now" />
      } @else {
        <ul class="m-0 grid list-none gap-6 p-0 md:grid-cols-2 lg:grid-cols-3">
          @for (c of rows(); track c.clinic.id; let i = $index) {
            <li
              [id]="c.clinic.id"
              appReveal
              [revealDelay]="(i % 3) * 80"
              class="grid scroll-mt-24 gap-3"
            >
              <app-clinic-card [clinic]="c.clinic" [headingLevel]="2" />
              @if (c.doctors.length) {
                <p class="m-0 px-2 text-sm text-ink-soft">
                  Consulting here:
                  @for (d of c.doctors; track d.id; let last = $last) {
                    <a [routerLink]="['/doctors', d.slug]" class="font-bold text-olive-dark">{{
                      d.name
                    }}</a>{{ last ? '' : ', ' }}
                  }
                </p>
              }
            </li>
          } @empty {
            <li class="col-span-full"><app-empty-state title="Clinic details coming soon" /></li>
          }
        </ul>
      }
    </div>
    <app-page-cta />
  `,
})
export class ClinicsPage {
  private readonly data = inject(HeroData);
  protected readonly clinics = this.data.clinics();
  private readonly doctors = this.data.doctors();
  protected readonly crumbs: Crumb[] = [{ label: 'Home', link: '/' }, { label: 'Clinics' }];

  protected readonly rows = computed(() =>
    (this.clinics.value() ?? []).map((clinic) => ({
      clinic,
      doctors: (this.doctors.value() ?? [])
        .filter((d) => d.clinicIds.includes(clinic.id))
        .map((d) => ({ id: d.id, name: doctorDisplayName(d), slug: doctorSlug(d) })),
    })),
  );

  constructor() {
    const seo = inject(Seo);
    effect(() => {
      const abs = (p: string) => seo.absolute(p);
      seo.set({
        title: 'Ayurvedic clinics in Rajkot',
        description:
          'Addresses, timings and directions for our Ayurveda and Panchakarma clinics in Rajkot.',
        path: '/clinics',
        jsonLd: [
          breadcrumbLd(this.crumbs, abs),
          ...(this.clinics.value() ?? []).map((c) => clinicLd(c, this.data.settings(), abs)),
        ],
      });
    });
  }
}
