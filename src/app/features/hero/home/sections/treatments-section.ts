import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { slugOf } from '../../../../data/slug';
import { RevealDirective } from '../../../../shared/motion/reveal.directive';
import { EmptyState } from '../../../../shared/ui/empty-state';
import { SectionHeading } from '../../../../shared/ui/section-heading';
import { Skeleton } from '../../../../shared/ui/skeleton';
import { HeroData } from '../../data/hero-data';
import { CatalogueCard } from '../../ui/catalogue-card';

import { Backdrop } from '../../ui/backdrop';
@Component({
  selector: 'app-treatments-section',
  imports: [
    Backdrop,
    MatButtonModule,
    RouterLink,
    RevealDirective,
    EmptyState,
    SectionHeading,
    Skeleton,
    CatalogueCard,
  ],
  template: `
    <app-backdrop name="treatments-bg" [wash]="0.1" />
    <section id="treatments" class="scroll-mt-24 py-20" aria-labelledby="treatments-title">
      <div class="mx-auto max-w-6xl px-4">
        <app-section-heading
          eyebrow="What we offer"
          title="Treatments"
          headingId="treatments-title"
          subtitle="Classical Ayurvedic therapies, chosen for your constitution and condition."
        />
        @if (categories.isLoading()) {
          <app-skeleton [rows]="3" label="Loading treatments" />
        } @else if (categories.error()) {
          <app-empty-state tone="error" title="Treatments are unavailable right now" />
        } @else {
          <ul class="m-0 grid list-none gap-6 p-0 sm:grid-cols-2 lg:grid-cols-3">
            @for (c of categories.value(); track c.id; let i = $index) {
              <li appReveal [revealDelay]="(i % 3) * 80">
                <app-catalogue-card
                  [name]="c.name"
                  [details]="c.details"
                  [imageUrl]="c.imageUrl"
                  [link]="['/treatments', slug(c)]"
                  cta="Explore therapies"
                />
              </li>
            } @empty {
              <li class="col-span-full">
                <app-empty-state title="Treatments will be listed soon" />
              </li>
            }
          </ul>
          <div class="mt-10 text-center">
            <a matButton="outlined" routerLink="/treatments">See all treatments</a>
          </div>
        }
      </div>
    </section>
  `,
  host: { class: 'relative isolate block overflow-hidden' },
})
export class TreatmentsSection {
  protected readonly categories = inject(HeroData).categories();
  protected readonly slug = slugOf;
}
