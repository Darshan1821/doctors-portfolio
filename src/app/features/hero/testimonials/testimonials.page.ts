import { Component, computed, effect, inject } from '@angular/core';
import { Seo } from '../../../shared/seo/seo';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Skeleton } from '../../../shared/ui/skeleton';
import { HeroData } from '../data/hero-data';
import { breadcrumbLd } from '../data/structured-data';
import { orderTestimonials, ratingSummary } from '../data/testimonials';
import { Crumb, PageHeader } from '../ui/page-header';
import { PageCta } from '../ui/page-cta';
import { StarRating } from '../../../shared/ui/star-rating';
import { TestimonialCard } from '../ui/testimonial-card';

/**
 * `/testimonials`: every published review in an even grid; cards share one
 * height (see TestimonialCard), and "Read more" grows only that card's row.
 * No Review/AggregateRating JSON-LD: Google ignores self-hosted reviews of the business itself.
 */
@Component({
  selector: 'app-testimonials-page',
  imports: [PageHeader, PageCta, TestimonialCard, StarRating, EmptyState, Skeleton],
  template: `
    <app-page-header
      background="testimonial-bg"
      eyebrow="Patient stories"
      title="Testimonials"
      [crumbs]="crumbs"
    />
    <div class="mx-auto max-w-6xl px-4 py-14">
      @if (list.isLoading() && !items().length) {
        <app-skeleton [rows]="4" label="Loading reviews" />
      } @else if (items().length) {
        @if (summary(); as s) {
          <p class="mb-10 flex flex-wrap items-center justify-center gap-2 text-ink-soft">
            <app-star-rating [value]="s.average" [size]="20" />
            <span
              ><strong class="text-ink">{{ s.label }} out of 5</strong> from {{ s.count }} patient
              reviews</span
            >
          </p>
        }
        <ul class="m-0 grid list-none gap-6 p-0 md:grid-cols-2 lg:grid-cols-3">
          @for (t of items(); track t.id) {
            <li><app-testimonial-card [testimonial]="t" /></li>
          }
        </ul>
      } @else {
        <app-empty-state
          title="No reviews yet"
          message="Patient stories will appear here after their visits."
        />
      }
    </div>
    <app-page-cta
      title="Begin your own healing journey"
      text="Book a consultation to find the right treatment for you."
    />
  `,
})
export class TestimonialsPage {
  protected readonly list = inject(HeroData).testimonials();
  protected readonly items = computed(() => orderTestimonials(this.list.value() ?? []));
  protected readonly summary = computed(() => ratingSummary(this.items()));
  protected readonly crumbs: Crumb[] = [{ label: 'Home', link: '/' }, { label: 'Testimonials' }];

  constructor() {
    const seo = inject(Seo);
    effect(() => {
      const s = this.summary();
      seo.set({
        title: 'Patient testimonials',
        description: s
          ? `Rated ${s.label} out of 5 by ${s.count} patients: experiences of Ayurvedic care and Panchakarma in Rajkot.`
          : 'Patient experiences of Ayurvedic care and Panchakarma in Rajkot.',
        path: '/testimonials',
        jsonLd: [breadcrumbLd(this.crumbs, (p) => seo.absolute(p))],
      });
    });
  }
}
