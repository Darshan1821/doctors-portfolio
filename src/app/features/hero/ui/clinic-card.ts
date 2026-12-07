import { Component, computed, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { LucideClock, LucideMapPin, LucideNavigation } from '@lucide/angular';
import { Clinic } from '../../../data/models';
import { mapsUrl, timingText } from '../../../data/site-content';

@Component({
  selector: 'app-clinic-card',
  imports: [MatButtonModule, LucideClock, LucideMapPin, LucideNavigation],
  template: `
    <article class="flex h-full flex-col gap-4 rounded-lg bg-white p-6 shadow-soft">
      @if (headingLevel() === 2) {
        <h2 class="m-0 text-2xl leading-snug">{{ clinic().name }}</h2>
      } @else {
        <h3 class="m-0 text-2xl leading-snug">{{ clinic().name }}</h3>
      }
      <p class="m-0 flex gap-3 text-ink-soft">
        <svg lucideMapPin [size]="18" class="mt-1 shrink-0 text-olive" aria-hidden="true"></svg>
        <span>
          {{ clinic().location.address }}
          @if (clinic().location.city) {
            <br />{{ clinic().location.city }}
          }
        </span>
      </p>
      @if (clinic().timings.length) {
        <div class="flex gap-3 text-ink-soft">
          <svg lucideClock [size]="18" class="mt-1 shrink-0 text-olive" aria-hidden="true"></svg>
          <dl class="m-0 grid gap-1">
            @for (t of clinic().timings; track $index) {
              <div>
                <dt class="inline font-bold text-ink">{{ t.label }}:</dt>
                <dd class="m-0 inline">{{ timing(t) }}</dd>
              </div>
            }
          </dl>
        </div>
      }
      <div class="mt-auto pt-2">
        <a matButton="outlined" [href]="map()" target="_blank" rel="noopener">
          <svg lucideNavigation matButtonIcon [size]="16" aria-hidden="true"></svg>
          Directions<span class="sr-only"> to {{ clinic().name }} (opens Google Maps)</span>
        </a>
      </div>
    </article>
  `,
  host: { class: 'block h-full' },
})
export class ClinicCard {
  readonly clinic = input.required<Clinic>();
  /** 2 when the card sits directly under the page h1 (e.g. /clinics). */
  readonly headingLevel = input<2 | 3>(3);
  protected readonly timing = timingText;
  protected readonly map = computed(() =>
    mapsUrl(this.clinic().location.latitude, this.clinic().location.longitude),
  );
}
