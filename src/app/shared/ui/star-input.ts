import { Component, input, model, signal } from '@angular/core';
import { LucideStar } from '@lucide/angular';
import { RATING_WORDS } from '../../data/engagement/feedback';

let nextId = 0;

/**
 * 1–5 star picker built on native radio buttons, so arrow keys, screen readers
 * and form semantics work without extra code. Each star is a 44 px target.
 */
@Component({
  selector: 'app-star-input',
  imports: [LucideStar],
  template: `
    <fieldset class="m-0 border-0 p-0">
      <legend class="mb-1 text-sm font-semibold">{{ label() }}</legend>
      <div class="stars" (mouseleave)="hover.set(0)">
        @for (n of [1, 2, 3, 4, 5]; track n) {
          <input
            type="radio"
            class="sr-only"
            [id]="id + n"
            [name]="id"
            [value]="n"
            [checked]="value() === n"
            (change)="value.set(n)"
          />
          <label
            [for]="id + n"
            class="star"
            [class.on]="n <= (hover() || value())"
            (mouseenter)="hover.set(n)"
          >
            <span class="sr-only">{{ n }} {{ n === 1 ? 'star' : 'stars' }}, {{ words[n] }}</span>
            <span aria-hidden="true" class="inline-flex"><svg lucideStar [size]="30"></svg></span>
          </label>
        }
        <span class="ml-2 text-sm text-ink-soft" aria-hidden="true">{{
          words[hover() || value()]
        }}</span>
      </div>
    </fieldset>
  `,
  styles: `
    .stars {
      display: flex;
      align-items: center;
    }
    .star {
      display: inline-grid;
      place-items: center;
      width: 2.75rem;
      height: 2.75rem;
      border-radius: 999px;
      color: var(--app-sand);
      cursor: pointer;
      transition:
        color 120ms ease,
        transform 120ms ease;
    }
    .star.on {
      color: var(--app-gold);
    }
    .star.on svg {
      fill: currentColor;
    }
    .star:active {
      transform: scale(0.92);
    }
    input:focus-visible + .star {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 2px;
    }
    @media (prefers-reduced-motion: reduce) {
      .star {
        transition: none;
      }
    }
  `,
})
export class StarInput {
  readonly label = input('Your rating');
  readonly value = model(0);
  protected readonly id = `star-${nextId++}-`;
  protected readonly words = RATING_WORDS;
  protected readonly hover = signal(0);
}
