import { Component, computed, input } from '@angular/core';
import { LucideStar } from '@lucide/angular';

/**
 * Read-only 1–5 star rating. The filled state sits on a wrapper span because the
 * Lucide directive owns the SVG's `class` attribute (a class binding on the SVG is lost).
 */
@Component({
  selector: 'app-star-rating',
  imports: [LucideStar],
  template: `
    <span class="sr-only">Rated {{ value() }} out of 5</span>
    @for (filled of stars(); track $index) {
      <span class="star" [class.filled]="filled" aria-hidden="true">
        <svg lucideStar [size]="size()"></svg>
      </span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      gap: 2px;
      color: var(--app-sand);
    }
    .star {
      display: inline-flex;
    }
    .filled {
      color: var(--app-gold);
    }
    .filled svg {
      fill: currentColor;
    }
  `,
})
export class StarRating {
  readonly value = input.required<number>();
  readonly size = input(16);
  protected readonly stars = computed(() =>
    [1, 2, 3, 4, 5].map((n) => n <= Math.round(this.value())),
  );
}
