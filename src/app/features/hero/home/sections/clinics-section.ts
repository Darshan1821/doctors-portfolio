import { Component, inject } from '@angular/core';
import { RevealDirective } from '../../../../shared/motion/reveal.directive';
import { EmptyState } from '../../../../shared/ui/empty-state';
import { SectionHeading } from '../../../../shared/ui/section-heading';
import { Skeleton } from '../../../../shared/ui/skeleton';
import { HeroData } from '../../data/hero-data';
import { ClinicCard } from '../../ui/clinic-card';

import { Backdrop } from '../../ui/backdrop';
@Component({
  selector: 'app-clinics-section',
  imports: [Backdrop, RevealDirective, EmptyState, SectionHeading, Skeleton, ClinicCard],
  template: `
    <app-backdrop name="clinic-bg" [wash]="0.35" [mobileWash]="0.55" [frame]="true" />
    <section id="clinics" class="scroll-mt-24 py-20" aria-labelledby="clinics-title">
      <div class="mx-auto max-w-6xl px-4">
        <app-section-heading eyebrow="Visit us" title="Clinics" headingId="clinics-title" />
        @if (clinics.isLoading()) {
          <app-skeleton [rows]="3" label="Loading clinics" />
        } @else if (clinics.error()) {
          <app-empty-state tone="error" title="Clinics are unavailable right now" />
        } @else {
          <ul class="m-0 grid list-none gap-6 p-0 md:grid-cols-3">
            @for (c of clinics.value(); track c.id; let i = $index) {
              <li appReveal [revealDelay]="i * 80"><app-clinic-card [clinic]="c" /></li>
            } @empty {
              <li class="col-span-full"><app-empty-state title="Clinic details coming soon" /></li>
            }
          </ul>
        }
      </div>
    </section>
  `,
  host: { class: 'relative isolate block overflow-hidden' },
})
export class ClinicsSection {
  protected readonly clinics = inject(HeroData).clinics();
}
