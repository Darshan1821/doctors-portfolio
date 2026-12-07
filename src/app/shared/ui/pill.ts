import { Component, input } from '@angular/core';

export type PillTone = 'info' | 'warn' | 'success' | 'muted' | 'danger';

/** Small status label. Colour is never the only signal: the text always says it. */
@Component({
  selector: 'app-pill',
  template: `<ng-content />`,
  host: { '[class]': "'tone-' + tone()" },
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      padding: 0.15rem 0.65rem;
      border-radius: var(--app-radius-pill);
      font-size: 0.8rem;
      font-weight: 700;
      white-space: nowrap;
    }
    :host(.tone-info) {
      background: #e3ecf3;
      color: #2a4a62;
    }
    :host(.tone-warn) {
      background: #f8ecd0;
      color: #6b4e0e;
    }
    :host(.tone-success) {
      background: #dfe8d6;
      color: #2f4223;
    }
    :host(.tone-muted) {
      background: var(--app-sand-light);
      color: var(--app-ink-soft);
    }
    :host(.tone-danger) {
      background: #f6dcd8;
      color: #7a1f16;
    }
  `,
})
export class Pill {
  readonly tone = input<PillTone>('muted');
}
