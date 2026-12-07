import { Component, computed, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { LucideCalendarCheck, LucideMessageCircle } from '@lucide/angular';
import { HeroData } from '../data/hero-data';
import { whatsappUrl } from '../../../data/site-content';

/** Closing call to action used at the bottom of inner pages. */
@Component({
  selector: 'app-page-cta',
  imports: [MatButtonModule, RouterLink, LucideCalendarCheck, LucideMessageCircle],
  template: `
    <section class="mx-auto my-16 max-w-6xl px-4" aria-labelledby="cta-title">
      <div
        class="grid gap-8 rounded-lg bg-olive-dark p-8 text-cream md:grid-cols-[1fr_auto] md:items-center md:gap-12 md:p-12"
      >
        <div class="grid gap-3">
          <h2 id="cta-title" class="m-0 text-3xl italic text-cream md:text-4xl">{{ title() }}</h2>
          <p class="m-0 max-w-[60ch] text-cream/90">{{ text() }}</p>
        </div>
        <div class="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <a matButton="filled" routerLink="/patient" class="cta-primary">
            <svg lucideCalendarCheck matButtonIcon [size]="18" aria-hidden="true"></svg>Book
            appointment
          </a>
          <a
            matButton="outlined"
            [href]="wa()"
            target="_blank"
            rel="noopener"
            class="cta-secondary"
          >
            <svg lucideMessageCircle matButtonIcon [size]="18" aria-hidden="true"></svg>WhatsApp
          </a>
        </div>
      </div>
    </section>
  `,
  styles: `
    .cta-primary,
    .cta-secondary {
      height: 48px;
      padding-inline: 24px;
    }
    .cta-primary {
      --mat-button-filled-container-color: var(--app-cream);
      --mat-button-filled-label-text-color: var(--app-olive-dark);
    }
    .cta-secondary {
      --mat-button-outlined-label-text-color: var(--app-cream);
      --mat-button-outlined-outline-color: var(--app-cream);
    }
  `,
})
export class PageCta {
  readonly title = input('Begin your healing journey');
  readonly text = input('Book a consultation, or message us with any questions first.');
  readonly whatsappText = input<string>();
  private readonly s = inject(HeroData).settings;
  protected readonly wa = computed(() => whatsappUrl(this.s().whatsapp, this.whatsappText()));
}
