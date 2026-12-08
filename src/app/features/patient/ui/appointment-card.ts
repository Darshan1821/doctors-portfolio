import { PatientStore } from '../data/patient-store';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideChevronRight } from '@lucide/angular';
import { nextStep, slotLabel } from '../../../data/booking/booking-ui';
import { Appointment } from '../../../data/booking/types';
import { StatusChip } from '../../../shared/ui/status-chip';

/** One appointment in a list: time, doctor, place, status and what to do next. */
@Component({
  selector: 'app-appointment-card',
  imports: [RouterLink, StatusChip, LucideChevronRight],
  template: `
    <a class="card" [routerLink]="['/patient/appointments', a().id]" [class.action]="!!step()">
      <span class="grid min-w-0 flex-1 gap-1">
        <span class="font-semibold">{{ when() }}</span>
        <span class="text-sm text-ink-soft"
          >{{ a().doctorName }} · {{ a().locationName }}{{ store.forLabel(a()) }}</span
        >
        @if (step(); as s) {
          <span class="text-sm step">{{ s }}</span>
        }
      </span>
      <app-status-chip [status]="a().status" />
      <svg lucideChevronRight [size]="18" aria-hidden="true"></svg>
    </a>
  `,
  styles: `
    .card {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 1rem 1.25rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
      color: var(--app-ink);
      text-decoration: none;
    }
    .card:hover {
      border-color: var(--app-olive);
    }
    .card:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 2px;
    }
    .card.action {
      border-left: 4px solid var(--app-gold, #c8a24a);
    }
    .step {
      color: var(--app-olive-dark);
    }
    svg {
      flex-shrink: 0;
      color: var(--app-ink-soft);
    }
  `,
})
export class AppointmentCard {
  readonly a = input.required<Appointment>();
  protected readonly store = inject(PatientStore);
  protected readonly when = computed(() => slotLabel(this.a()));
  protected readonly step = computed(() => nextStep(this.a()));
}
