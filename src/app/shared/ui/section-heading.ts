import { Component, input } from '@angular/core';

/** Centered display heading with the botanical divider used across the hero site. */
@Component({
  selector: 'app-section-heading',
  template: `
    @if (eyebrow()) {
      <p class="eyebrow">{{ eyebrow() }}</p>
    }
    <h2 [id]="headingId()">{{ title() }}</h2>
    <svg class="divider" viewBox="0 0 120 12" aria-hidden="true">
      <path d="M0 6h48M72 6h48" stroke="currentColor" stroke-width="1" />
      <path d="M60 1c3 3 3 7 0 10-3-3-3-7 0-10z" fill="currentColor" />
    </svg>
    @if (subtitle()) {
      <p class="subtitle">{{ subtitle() }}</p>
    }
  `,
  styles: `
    :host {
      display: grid;
      justify-items: center;
      gap: 0.5rem;
      text-align: center;
      margin-block-end: 2rem;
    }
    .eyebrow {
      margin: 0;
      letter-spacing: 0.18em;
      text-transform: uppercase;
      font-size: 0.8rem;
      color: var(--app-gold-text);
      font-weight: 700;
    }
    h2 {
      margin: 0;
      font-size: clamp(2rem, 4vw, 3rem);
      font-style: italic;
    }
    .divider {
      width: 7.5rem;
      color: var(--app-sand);
    }
    .subtitle {
      margin: 0;
      max-width: 40rem;
      color: var(--app-ink-soft);
    }
  `,
})
export class SectionHeading {
  readonly title = input.required<string>();
  readonly eyebrow = input<string>();
  readonly subtitle = input<string>();
  readonly headingId = input<string>();
}
