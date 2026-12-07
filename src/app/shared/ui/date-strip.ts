import { Component, computed, input, model } from '@angular/core';
import { IsoDate, dayRange, formatDay } from '../time/ist';

/**
 * Horizontal, scrollable day picker for booking (PRD §10).
 * Keyboard: Tab moves between days; Enter/Space selects.
 */
@Component({
  selector: 'app-date-strip',
  template: `
    <div class="strip" role="listbox" [attr.aria-label]="label()">
      @for (day of days(); track day.iso) {
        <button
          type="button"
          role="option"
          class="day"
          [class.selected]="day.iso === selected()"
          [attr.aria-selected]="day.iso === selected()"
          [disabled]="day.disabled"
          [attr.aria-label]="day.full"
          (click)="selected.set(day.iso)"
        >
          <span class="dow">{{ day.dow }}</span>
          <span class="num">{{ day.num }}</span>
          <span class="mon">{{ day.mon }}</span>
        </button>
      }
    </div>
  `,
  styles: `
    /* The strip scrolls inside its container; never let its width stretch the page. */
    :host {
      display: block;
      min-width: 0;
      contain: inline-size;
    }
    .strip {
      display: flex;
      gap: 0.5rem;
      overflow-x: auto;
      padding: 0.25rem;
      scroll-snap-type: x mandatory;
      scrollbar-width: thin;
    }
    .day {
      flex: 0 0 4.25rem;
      scroll-snap-align: start;
      display: grid;
      justify-items: center;
      gap: 0.1rem;
      padding: 0.6rem 0;
      border-radius: var(--app-radius-md);
      border: 1px solid var(--mat-sys-outline-variant);
      background: var(--mat-sys-surface-container-lowest);
      color: var(--app-ink);
      cursor: pointer;
      font: inherit;
      transition:
        background-color var(--app-duration-short) var(--app-ease-standard),
        transform var(--app-duration-short) var(--app-ease-standard);
    }
    .day:hover:not(:disabled) {
      transform: translateY(-2px);
    }
    .day.selected {
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
      border-color: transparent;
    }
    .day:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
    .dow,
    .mon {
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    .num {
      font-size: 1.35rem;
      font-weight: 700;
    }
  `,
})
export class DateStrip {
  readonly start = input.required<IsoDate>();
  readonly count = input(14);
  readonly isDisabled = input<(iso: IsoDate) => boolean>(() => false);
  readonly label = input('Choose a date');
  readonly selected = model<IsoDate | null>(null);

  protected readonly days = computed(() =>
    dayRange(this.start(), this.count()).map((iso) => ({
      iso,
      dow: formatDay(iso, { weekday: 'short' }),
      num: formatDay(iso, { day: 'numeric' }),
      mon: formatDay(iso, { month: 'short' }),
      full: formatDay(iso, { weekday: 'long', day: 'numeric', month: 'long' }),
      disabled: this.isDisabled()(iso),
    })),
  );
}
