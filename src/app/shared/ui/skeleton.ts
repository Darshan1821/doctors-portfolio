import { Component, computed, input } from '@angular/core';

/** Loading placeholder. Announced once to screen readers via `label`. */
@Component({
  selector: 'app-skeleton',
  template: `
    <span class="visually-hidden" role="status">{{ label() }}</span>
    @for (line of lines(); track $index) {
      <span class="bar" [style.width]="line" aria-hidden="true"></span>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.6rem;
    }
    .bar {
      display: block;
      height: 0.9rem;
      border-radius: var(--app-radius-sm);
      background: linear-gradient(90deg, var(--app-sand-light), #f3efe9, var(--app-sand-light));
      background-size: 200% 100%;
      animation: shimmer 1.4s linear infinite;
    }
    @keyframes shimmer {
      to {
        background-position: -200% 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .bar {
        animation: none;
      }
    }
  `,
})
export class Skeleton {
  readonly rows = input(3);
  readonly label = input('Loading…');
  protected readonly lines = computed(() =>
    Array.from({ length: this.rows() }, (_, i) => (i === this.rows() - 1 ? '60%' : '100%')),
  );
}
