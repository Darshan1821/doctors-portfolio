import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { LucideCalendarPlus } from '@lucide/angular';
import { UPCOMING, byStart } from '../../../data/booking/booking-ui';
import { valueOf } from '../../../shared/resource-value';
import { EmptyState } from '../../../shared/ui/empty-state';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Skeleton } from '../../../shared/ui/skeleton';
import { PatientStore } from '../data/patient-store';
import { AppointmentCard } from '../ui/appointment-card';

/** PAT-15, PAT-30: upcoming first (soonest on top), then past (latest on top). */
@Component({
  selector: 'app-patient-appointments',
  imports: [
    PortalPage,
    MatButtonModule,
    RouterLink,
    EmptyState,
    Skeleton,
    AppointmentCard,
    LucideCalendarPlus,
  ],
  template: `
    <app-portal-page title="Appointments">
      <a matButton="filled" routerLink="/patient/book" class="justify-self-start" actions>
        <svg lucideCalendarPlus matButtonIcon [size]="18" aria-hidden="true"></svg>Book
      </a>
      @if (store.appointments.isLoading() && !store.appointments.hasValue()) {
        <app-skeleton label="Loading appointments" [rows]="4" />
      } @else if (store.appointments.error()) {
        <app-empty-state framed tone="error" title="Appointments could not be loaded">
          <button matButton="outlined" type="button" (click)="store.appointments.reload()">
            Retry
          </button>
        </app-empty-state>
      } @else if (!all().length) {
        <app-empty-state
          framed
          title="No appointments yet"
          message="Book a consultation and it will appear here."
        />
      } @else {
        <section class="grid gap-3" aria-labelledby="up">
          <h2 id="up" class="m-0 text-xl">Upcoming</h2>
          @for (a of upcoming(); track a.id) {
            <app-appointment-card [a]="a" />
          } @empty {
            <p class="m-0 text-ink-soft">Nothing booked ahead.</p>
          }
        </section>
        @if (past().length) {
          <section class="grid gap-3" aria-labelledby="past">
            <h2 id="past" class="m-0 text-xl">Past and cancelled</h2>
            @for (a of past(); track a.id) {
              <app-appointment-card [a]="a" />
            }
          </section>
        }
      }
    </app-portal-page>
  `,
})
export class PatientAppointmentsPage {
  protected readonly store = inject(PatientStore);
  protected readonly all = computed(() => valueOf(this.store.appointments) ?? []);
  protected readonly upcoming = computed(() =>
    this.all()
      .filter((a) => UPCOMING.includes(a.status))
      .sort(byStart(1)),
  );
  protected readonly past = computed(() =>
    this.all()
      .filter((a) => !UPCOMING.includes(a.status))
      .sort(byStart(-1)),
  );
}
