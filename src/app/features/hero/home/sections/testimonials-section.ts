import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { LucideArrowRight } from '@lucide/angular';
import { RevealDirective } from '../../../../shared/motion/reveal.directive';
import { SectionHeading } from '../../../../shared/ui/section-heading';
import { HeroData } from '../../data/hero-data';
import { orderTestimonials, ratingSummary } from '../../data/testimonials';
import { StarRating } from '../../../../shared/ui/star-rating';
import { TestimonialCard } from '../../ui/testimonial-card';

const FEATURED = 3;

/**
 * Home: three featured reviews plus the overall rating, linking to `/testimonials`.
 * Phones get a swipeable row (one card + a peek of the next) instead of a tall stack;
 * nothing auto-rotates. Hidden until there are published testimonials (HERO-8).
 */
import { Backdrop } from '../../ui/backdrop';
@Component({
  selector: 'app-testimonials-section',
  imports: [
    Backdrop,
    RevealDirective,
    SectionHeading,
    TestimonialCard,
    StarRating,
    MatButtonModule,
    RouterLink,
    LucideArrowRight,
  ],
  template: `
    <app-backdrop name="testimonial-bg" [wash]="0.1" />
    @if (featured().length) {
      <section
        id="testimonials"
        class="mx-auto max-w-6xl scroll-mt-24 px-4 py-20"
        aria-labelledby="testimonials-title"
      >
        <app-section-heading
          eyebrow="Patient stories"
          title="Testimonials"
          headingId="testimonials-title"
        />
        @if (summary(); as s) {
          <p class="-mt-4 mb-10 flex items-center justify-center gap-2 text-ink-soft">
            <app-star-rating [value]="s.average" [size]="18" />
            <span
              ><strong class="text-ink">{{ s.label }} out of 5</strong> from {{ s.count }} patient
              reviews</span
            >
          </p>
        }
        <ul class="row m-0 list-none p-0" aria-label="Featured patient reviews" tabindex="0">
          @for (t of featured(); track t.id; let i = $index) {
            <li appReveal [revealDelay]="i * 80"><app-testimonial-card [testimonial]="t" /></li>
          }
        </ul>
        @if (total() > featured().length) {
          <div class="mt-10 text-center">
            <a matButton="outlined" routerLink="/testimonials">
              Read all {{ total() }} patient stories
              <svg
                lucideArrowRight
                matButtonIcon
                iconPositionEnd
                [size]="16"
                aria-hidden="true"
              ></svg>
            </a>
          </div>
        }
      </section>
    }
  `,
  styles: `
    /* Phones: horizontal scroll-snap row. md+: three-column grid. */
    .row {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: 85%;
      gap: 1rem;
      overflow-x: auto;
      scroll-snap-type: x mandatory;
      overscroll-behavior-x: contain;
      padding-bottom: 0.5rem;
      scrollbar-width: thin;
    }
    .row > li {
      scroll-snap-align: start;
    }
    .row:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 4px;
    }
    @media (min-width: 768px) {
      .row {
        grid-auto-flow: row;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 1.5rem;
        overflow: visible;
        padding-bottom: 0;
      }
    }
  `,
  host: { class: 'relative isolate block overflow-hidden' },
})
export class TestimonialsSection {
  private readonly testimonials = inject(HeroData).testimonials();
  private readonly ordered = computed(() => orderTestimonials(this.testimonials.value() ?? []));
  protected readonly featured = computed(() => this.ordered().slice(0, FEATURED));
  protected readonly total = computed(() => this.ordered().length);
  protected readonly summary = computed(() => ratingSummary(this.ordered()));
}
