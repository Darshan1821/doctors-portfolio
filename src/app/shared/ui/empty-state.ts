import { Component, booleanAttribute, input } from '@angular/core';
import { LucideLeaf } from '@lucide/angular';

/** Friendly empty/error state. Project an action button as content. */
@Component({
  selector: 'app-empty-state',
  imports: [LucideLeaf],
  template: `
    <svg lucideLeaf [size]="40" class="icon"></svg>
    @if (page()) {
      <h1>{{ title() }}</h1>
    } @else {
      <h2>{{ title() }}</h2>
    }
    @if (message()) {
      <p>{{ message() }}</p>
    }
    <ng-content />
  `,
  host: {
    '[attr.role]': "tone() === 'error' ? 'alert' : null",
    '[class.error]': "tone() === 'error'",
    '[class.framed]': 'framed()',
  },
  styles: `
    :host {
      display: grid;
      justify-items: center;
      gap: 0.5rem;
      padding: 2rem 1rem;
      text-align: center;
      color: var(--app-ink-soft);
    }
    .icon {
      color: var(--app-sand);
    }
    :host(.framed) {
      padding: 3rem 1.5rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
    }
    h1,
    h2,
    p {
      justify-self: center;
      text-align: center;
    }
    h1,
    h2 {
      margin: 0;
      font-size: 1.4rem;
    }
    p {
      margin: 0;
      max-width: 28rem;
    }
    :host(.error) .icon {
      color: var(--mat-sys-error);
    }
  `,
})
export class EmptyState {
  readonly title = input.required<string>();
  readonly message = input<string>();
  readonly tone = input<'neutral' | 'error'>('neutral');
  /** White bordered panel, for use inside admin lists and tabs. */
  readonly framed = input(false, { transform: booleanAttribute });
  /** The whole page is this state (e.g. "not found"): the title is the page's h1. */
  readonly page = input(false, { transform: booleanAttribute });
}
