import { Component, computed, input, model } from '@angular/core';

export interface TimeSlot {
  /** 24h `HH:mm` in clinic time. */
  start: string;
  available: boolean;
}

/** Time chips grouped into Morning / Afternoon / Evening (PRD §10). */
@Component({
  selector: 'app-time-slot-picker',
  template: `
    @for (group of groups(); track group.label) {
      @if (group.slots.length) {
        <section class="group" [attr.aria-label]="group.label">
          <h4>{{ group.label }}</h4>
          <div class="chips">
            @for (slot of group.slots; track slot.start) {
              <button
                type="button"
                class="chip"
                [class.selected]="slot.start === selected()"
                [attr.aria-pressed]="slot.start === selected()"
                [disabled]="!slot.available"
                (click)="selected.set(slot.start)"
              >
                {{ to12h(slot.start) }}
                @if (!slot.available) {
                  <span class="visually-hidden">(booked)</span>
                }
              </button>
            }
          </div>
        </section>
      }
    } @empty {
      <p class="none">No slots on this day.</p>
    }
    @if (allBooked()) {
      <p class="none">All slots on this day are booked.</p>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 1rem;
    }
    h4 {
      margin: 0 0 0.5rem;
      font: var(--mat-sys-title-small);
      color: var(--app-ink-soft);
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .chip {
      min-width: 5.5rem;
      padding: 0.55rem 0.9rem;
      border-radius: var(--app-radius-pill);
      font: inherit;
      font-weight: 700;
      border: 1px solid var(--mat-sys-outline-variant);
      background: var(--mat-sys-surface-container-lowest);
      color: var(--app-ink);
      cursor: pointer;
      transition:
        background-color var(--app-duration-short) var(--app-ease-standard),
        transform var(--app-duration-short) var(--app-ease-emphasized);
    }
    .chip.selected {
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
      border-color: transparent;
      transform: scale(1.04);
    }
    .chip:disabled {
      text-decoration: line-through;
      opacity: 0.45;
      cursor: not-allowed;
    }
    .none {
      margin: 0;
      color: var(--app-ink-soft);
    }
  `,
})
export class TimeSlotPicker {
  readonly slots = input.required<TimeSlot[]>();
  readonly selected = model<string | null>(null);

  protected readonly groups = computed(() => groupSlots(this.slots()));
  protected readonly allBooked = computed(
    () => this.slots().length > 0 && this.slots().every((s) => !s.available),
  );

  protected to12h(hhmm: string): string {
    const [h, m] = hhmm.split(':').map(Number);
    const suffix = h >= 12 ? 'PM' : 'AM';
    return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${suffix}`;
  }
}

export function groupSlots(slots: TimeSlot[]) {
  const hour = (s: TimeSlot) => Number(s.start.slice(0, 2));
  return [
    { label: 'Morning', slots: slots.filter((s) => hour(s) < 12) },
    { label: 'Afternoon', slots: slots.filter((s) => hour(s) >= 12 && hour(s) < 17) },
    { label: 'Evening', slots: slots.filter((s) => hour(s) >= 17) },
  ].filter((g) => g.slots.length);
}
