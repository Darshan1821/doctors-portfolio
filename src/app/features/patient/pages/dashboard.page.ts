import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { LucideCalendarPlus, LucideUserRound } from '@lucide/angular';
import { AuthStore } from '../../../core/auth/auth.store';
import { UPCOMING, byStart, nextStep } from '../../../data/booking/booking-ui';
import { valueOf } from '../../../shared/resource-value';
import { EmptyState } from '../../../shared/ui/empty-state';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Skeleton } from '../../../shared/ui/skeleton';
import { PatientStore } from '../data/patient-store';
import { AppointmentCard } from '../ui/appointment-card';
import { ClaimsBanner } from '../ui/claims-banner';

/** PAT-10: what needs doing, what is next, and booking again with recent doctors. */
@Component({
  selector: 'app-patient-dashboard',
  imports: [
    PortalPage,
    MatButtonModule,
    RouterLink,
    EmptyState,
    Skeleton,
    AppointmentCard,
    ClaimsBanner,
    LucideCalendarPlus,
    LucideUserRound,
  ],
  template: `
    <app-portal-page [title]="greeting()">
      @if (
        store.profile.isLoading() ||
        (store.appointments.isLoading() && !store.appointments.hasValue())
      ) {
        <app-skeleton label="Loading" [rows]="4" />
      } @else {
        @if (!store.hasProfile()) {
          <section class="panel" aria-labelledby="start">
            <h2 id="start" class="m-0 text-2xl">Welcome</h2>
            <p class="m-0 text-ink-soft">
              Add a few details once, then book a consultation in a minute.
            </p>
            <a matButton="filled" routerLink="/patient/profile" class="justify-self-start">
              <svg lucideUserRound matButtonIcon [size]="18" aria-hidden="true"></svg>Add my details
            </a>
          </section>
        }

        <app-claims-banner />

        @if (todo().length) {
          <section class="grid gap-3" aria-labelledby="todo">
            <h2 id="todo" class="m-0 text-xl">Needs your attention</h2>
            @for (a of todo(); track a.id) {
              <app-appointment-card [a]="a" />
            }
          </section>
        }

        <section class="grid gap-3" aria-labelledby="next">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 id="next" class="m-0 text-xl">Coming up</h2>
            <a matButton routerLink="/patient/appointments">All appointments</a>
          </div>
          @for (a of coming(); track a.id) {
            <app-appointment-card [a]="a" />
          } @empty {
            <app-empty-state
              framed
              title="Nothing booked"
              message="Your next appointment will show here."
            >
              <a matButton="filled" routerLink="/patient/book">
                <svg lucideCalendarPlus matButtonIcon [size]="18" aria-hidden="true"></svg>Book a
                consultation
              </a>
            </app-empty-state>
          }
        </section>

        @if (recent().length) {
          <section class="grid gap-3" aria-labelledby="again">
            <h2 id="again" class="m-0 text-xl">Book again</h2>
            <div class="flex flex-wrap gap-2">
              @for (r of recent(); track r.doctorId + r.location) {
                <a
                  matButton="outlined"
                  routerLink="/patient/book"
                  [queryParams]="{ doctor: r.doctorId, location: r.location }"
                  >{{ r.doctorName }} · {{ r.locationName }}</a
                >
              }
            </div>
          </section>
        }
      }
    </app-portal-page>
  `,
  styles: `
    .panel {
      display: grid;
      gap: 1rem;
      padding: 1.5rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
    }
  `,
})
export class PatientDashboardPage {
  protected readonly store = inject(PatientStore);
  private readonly auth = inject(AuthStore);

  private readonly all = computed(() => valueOf(this.store.appointments) ?? []);
  protected readonly greeting = computed(() => {
    const name = valueOf(this.store.profile)?.name ?? this.auth.user()?.name ?? '';
    return name ? `Namaste, ${name.split(' ')[0]}` : 'Namaste';
  });
  protected readonly todo = computed(() =>
    this.all()
      .filter((a) => a.status === 'HELD')
      .sort(byStart(1)),
  );
  protected readonly coming = computed(() =>
    this.all()
      .filter((a) => UPCOMING.includes(a.status) && a.status !== 'HELD')
      .sort(byStart(1))
      .slice(0, 3),
  );
  /** Doctors and places seen before, most recent first (PAT-10 "Book again"). */
  protected readonly recent = computed(() => {
    const seen = new Map<
      string,
      { doctorId: string; doctorName: string; location: string; locationName: string }
    >();
    for (const a of [...this.all()].sort(byStart(-1))) {
      if (!['COMPLETED', 'CONFIRMED', 'CHECKED_IN'].includes(a.status)) continue;
      const key = `${a.doctorId}|${a.location}`;
      if (!seen.has(key)) seen.set(key, a);
    }
    return [...seen.values()].slice(0, 3);
  });
  protected readonly nextStep = nextStep;
}
