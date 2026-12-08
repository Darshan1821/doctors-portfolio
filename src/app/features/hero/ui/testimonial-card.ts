import { Component, computed, input, signal } from '@angular/core';
import { LucideQuote } from '@lucide/angular';
import { Testimonial } from '../../../data/models';
import { isLong } from '../data/testimonials';
import { StarRating } from '../../../shared/ui/star-rating';

/**
 * One patient review. Long reviews are clamped to 5 lines with an accessible
 * "Read more" toggle, so cards stay a similar height and the page stays short.
 */
@Component({
  selector: 'app-testimonial-card',
  imports: [LucideQuote, StarRating],
  template: `
    <figure class="m-0 flex h-full flex-col gap-4 rounded-lg bg-white p-6 shadow-soft">
      <div class="flex items-center justify-between">
        <svg lucideQuote [size]="24" class="text-gold" aria-hidden="true"></svg>
        <app-star-rating [value]="testimonial().ratings" />
      </div>
      <blockquote
        [id]="textId()"
        class="quote m-0 whitespace-pre-line font-display text-lg italic leading-relaxed text-ink"
        [class.clamped]="long() && !expanded()"
      >
        {{ testimonial().details.trim() }}
      </blockquote>
      @if (long()) {
        <button
          type="button"
          class="more self-start"
          [attr.aria-expanded]="expanded()"
          [attr.aria-controls]="textId()"
          (click)="expanded.set(!expanded())"
        >
          {{ expanded() ? 'Show less' : 'Read more' }}
        </button>
      } @else {
        <!-- Same height as the button, so every card lines up. -->
        <div class="more-slot" aria-hidden="true"></div>
      }
      <figcaption class="mt-auto border-t border-outline-variant pt-4">
        <strong class="block">{{ testimonial().displayName }}</strong>
        <span class="clinic text-sm text-ink-soft">{{ testimonial().clinicName }}</span>
      </figcaption>
    </figure>
  `,
  styles: `
    /* Every card reserves 5 lines of quote, the "Read more" row and 2 lines of
       clinic name, so collapsed cards are all the same height. */
    .quote {
      min-height: calc(5lh);
    }
    .more-slot {
      height: 44px;
    }
    .clinic {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      line-clamp: 2;
      overflow: hidden;
      min-height: calc(2lh);
    }
    .clamped {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 5;
      line-clamp: 5;
      overflow: hidden;
    }
    .more {
      min-height: 44px;
      padding: 0;
      border: 0;
      background: none;
      font: inherit;
      font-weight: 700;
      font-size: 0.875rem;
      color: var(--app-olive-dark);
      text-decoration: underline;
      text-underline-offset: 3px;
      cursor: pointer;
    }
    .more:hover {
      text-decoration-thickness: 2px;
    }
    .more:focus-visible {
      outline: 2px solid var(--app-olive-dark);
      outline-offset: 2px;
      border-radius: 2px;
    }
  `,
  host: { class: 'block h-full' },
})
export class TestimonialCard {
  readonly testimonial = input.required<Testimonial>();
  protected readonly expanded = signal(false);
  protected readonly long = computed(() => isLong(this.testimonial()));
  protected readonly textId = computed(() => `review-${this.testimonial().id}`);
}
