import { Component, computed, input } from '@angular/core';

export type AppointmentStatus =
  | 'HELD'
  | 'REQUESTED'
  | 'PAYMENT_SUBMITTED'
  | 'CONFIRMED'
  | 'RESCHEDULE_REQUESTED'
  | 'CHECKED_IN'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'NO_SHOW';

type Tone = 'info' | 'warn' | 'success' | 'muted' | 'danger';

export const STATUS_META: Record<AppointmentStatus, { label: string; tone: Tone }> = {
  HELD: { label: 'Awaiting payment', tone: 'warn' },
  REQUESTED: { label: 'Requested', tone: 'info' },
  PAYMENT_SUBMITTED: { label: 'Awaiting confirmation', tone: 'info' },
  CONFIRMED: { label: 'Confirmed', tone: 'success' },
  RESCHEDULE_REQUESTED: { label: 'Reschedule requested', tone: 'warn' },
  CHECKED_IN: { label: 'Checked in', tone: 'success' },
  COMPLETED: { label: 'Completed', tone: 'muted' },
  REJECTED: { label: 'Rejected', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'danger' },
  EXPIRED: { label: 'Expired', tone: 'muted' },
  NO_SHOW: { label: 'No-show', tone: 'muted' },
};

/** Appointment status pill (PRD §6.1). Colour is never the only signal: label always shown. */
@Component({
  selector: 'app-status-chip',
  template: `{{ meta().label }}`,
  host: { '[class]': "'tone-' + meta().tone" },
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      padding: 0.15rem 0.7rem;
      border-radius: var(--app-radius-pill);
      font-size: 0.8rem;
      font-weight: 700;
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
export class StatusChip {
  readonly status = input.required<AppointmentStatus>();
  protected readonly meta = computed(() => STATUS_META[this.status()]);
}
