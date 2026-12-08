import { valueOf } from '../../../shared/resource-value';
import { Component, computed, inject, resource } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { LucideChevronRight, LucideCircle, LucideCircleCheck } from '@lucide/angular';
import { FirestoreData } from '../../../data/firestore-data';
import { PortalPage } from '../../../shared/ui/portal-page';
import { DoctorSettings, Question, WeeklySchedule } from '../data/doctor-models';
import { DoctorWorkspace } from '../data/workspace';
import { WorkspaceGate } from '../ui/workspace-gate';
import { DoctorBookings } from '../data/bookings';
import { ACTIVE_STATUSES } from '../../../data/booking/types';
import { todayIst } from '../../../shared/time/ist';

interface Step {
  label: string;
  hint: string;
  link: string;
  done: boolean;
}

/**
 * DOC-40 (setup part): what is left before patients can find and book this
 * doctor. Appointment figures join this page in P7.
 */
@Component({
  selector: 'app-doctor-dashboard',
  imports: [
    PortalPage,
    WorkspaceGate,
    MatButtonModule,
    RouterLink,
    LucideCircle,
    LucideCircleCheck,
    LucideChevronRight,
  ],
  template: `
    <app-portal-page [title]="greeting()">
      <app-workspace-gate>
        @if (remaining()) {
          <section class="panel" aria-labelledby="setup">
            <div class="grid gap-1">
              <h2 id="setup" class="m-0 text-2xl">Set up your practice</h2>
              <p class="m-0 text-ink-soft">
                {{ steps().length - remaining() }} of {{ steps().length }} done.
              </p>
            </div>
            <div
              class="bar"
              role="progressbar"
              aria-label="Setup progress"
              [attr.aria-valuenow]="steps().length - remaining()"
              aria-valuemin="0"
              [attr.aria-valuemax]="steps().length"
            >
              <span
                [style.width.%]="(100 * (steps().length - remaining())) / steps().length"
              ></span>
            </div>
            <ol class="steps">
              @for (s of steps(); track s.label) {
                <li>
                  <a [routerLink]="s.link" class="step" [class.done]="s.done">
                    @if (s.done) {
                      <svg lucideCircleCheck [size]="22" aria-hidden="true"></svg>
                    } @else {
                      <svg lucideCircle [size]="22" aria-hidden="true"></svg>
                    }
                    <span class="grid flex-1 gap-0.5">
                      <span class="font-semibold"
                        >{{ s.label
                        }}<span class="sr-only">{{ s.done ? ' (done)' : ' (to do)' }}</span></span
                      >
                      <span class="text-sm text-ink-soft">{{ s.hint }}</span>
                    </span>
                    <svg lucideChevronRight [size]="18" aria-hidden="true"></svg>
                  </a>
                </li>
              }
            </ol>
          </section>
        } @else {
          <section class="panel" aria-labelledby="ready">
            <h2 id="ready" class="m-0 text-2xl">Your practice is set up</h2>
            <p class="m-0 text-ink-soft">
              Patients can find your profile and book the times you have opened.
            </p>
          </section>
        }

        <section class="tiles" aria-label="At a glance">
          <a routerLink="/doctor/calendar" class="tile">
            <span class="num">{{ todayCount() ?? '–' }}</span>
            <span>Appointments today</span>
          </a>
          <a routerLink="/doctor/requests" class="tile" [class.alert]="!!waiting()">
            <span class="num">{{ waiting() ?? '–' }}</span>
            <span>Waiting on you</span>
          </a>
          <a routerLink="/doctor/questions" class="tile">
            <span class="num">{{ openQuestions() ?? '–' }}</span>
            <span>Open questions</span>
          </a>
          <a routerLink="/doctor/availability" class="tile">
            <span class="num">{{ activeLocations() ?? '–' }}</span>
            <span>Locations taking bookings</span>
          </a>
        </section>
      </app-workspace-gate>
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
    .bar {
      height: 6px;
      border-radius: 999px;
      background: var(--app-sand-light);
      overflow: hidden;
    }
    .bar span {
      display: block;
      height: 100%;
      background: var(--app-olive);
      transition: width 300ms ease;
    }
    .steps {
      display: grid;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .step {
      display: flex;
      align-items: center;
      gap: 0.875rem;
      min-height: 56px;
      padding: 0.5rem 0.5rem;
      border-radius: var(--app-radius-md);
      color: var(--app-ink);
      text-decoration: none;
    }
    .step:hover {
      background: color-mix(in srgb, var(--app-olive) 6%, transparent);
    }
    .step:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 2px;
    }
    .step > svg:first-child {
      flex-shrink: 0;
      color: var(--app-ink-soft);
    }
    .step.done > svg:first-child {
      color: var(--app-olive);
    }
    .tiles {
      display: grid;
      gap: 1rem;
      grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
    }
    .tile {
      display: grid;
      gap: 0.25rem;
      padding: 1.25rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
      color: var(--app-ink);
      text-decoration: none;
    }
    .tile:hover {
      border-color: var(--app-olive);
    }
    .tile.alert {
      border-left: 4px solid var(--app-gold, #c8a24a);
    }
    .num {
      /* Body face: the display serif's old-style 1 and 0 read as I and O. */
      font-size: 2rem;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      line-height: 1.2;
      color: var(--app-olive-dark);
    }
    @media (prefers-reduced-motion: reduce) {
      .bar span {
        transition: none;
      }
    }
  `,
})
export class DoctorDashboardPage {
  private readonly ws = inject(DoctorWorkspace);
  private readonly data = inject(FirestoreData);
  private readonly bookings = inject(DoctorBookings);

  private readonly extras = resource({
    params: () => (this.ws.id() ? { id: this.ws.id(), uid: this.ws.uid() } : undefined),
    loader: async ({ params }) => {
      const [schedules, settings, questions, today, waiting] = await Promise.all([
        this.data.cachedList<WeeklySchedule>(`doctors/${params.id}/schedules`),
        this.data.cachedGet<DoctorSettings>(`doctors/${params.id}/private/settings`),
        this.data.cachedList<Question>('queries', { where: [['doctorUid', '==', params.uid]] }),
        this.bookings.onDays([todayIst()]),
        this.bookings.needingAction(),
      ]);
      return { schedules, settings, questions, today, waiting };
    },
  });

  protected readonly greeting = computed(() => {
    const p = valueOf(this.ws.profile);
    return p ? `Namaste, Dr. ${p.firstName}` : 'Dashboard';
  });

  protected readonly steps = computed<Step[]>(() => {
    const p = valueOf(this.ws.profile);
    const x = valueOf(this.extras);
    const hasHours = (x?.schedules ?? []).some(
      (s) => s.active !== false && Object.values(s.days ?? {}).some((d) => d.length),
    );
    const s = x?.settings;
    const paymentsReady =
      !!s &&
      (!!s.upiId || (!s.onlinePrepay && (p?.clinicIds ?? []).every((id) => s.payAtClinic?.[id])));
    return [
      {
        label: 'Complete your profile',
        hint: 'Photo and a few lines about you',
        link: '/doctor/profile',
        done: !!p?.photoUrl && (p?.bio?.length ?? 0) >= 80,
      },
      {
        label: 'Choose clinics and treatments',
        hint: 'Where you consult, your fees, what you offer',
        link: '/doctor/practice',
        done: (p?.clinicIds.length ?? 0) > 0 && (p?.treatmentIds?.length ?? 0) > 0,
      },
      {
        label: 'Set your weekly hours',
        hint: 'Sessions at each clinic, and online if you offer it',
        link: '/doctor/availability',
        done: hasHours,
      },
      {
        label: 'Add payment details',
        hint: 'Your UPI ID, or allow paying at the clinic',
        link: '/doctor/payments',
        done: paymentsReady,
      },
      {
        label: 'Publish your profile',
        hint: 'Show your page on the website',
        link: '/doctor/profile',
        done: p?.published !== false,
      },
    ];
  });
  protected readonly remaining = computed(() => this.steps().filter((s) => !s.done).length);

  protected readonly openQuestions = computed(() => {
    const q = valueOf(this.extras)?.questions;
    return q ? q.filter((x) => x.status !== 'resolved').length : null;
  });
  protected readonly todayCount = computed(() => {
    const t = valueOf(this.extras)?.today;
    return t
      ? t.filter((a) => ACTIVE_STATUSES.includes(a.status) || a.status === 'COMPLETED').length
      : null;
  });
  protected readonly waiting = computed(() => valueOf(this.extras)?.waiting.length ?? null);
  protected readonly activeLocations = computed(() => {
    const s = valueOf(this.extras)?.schedules;
    return s ? s.filter((x) => x.active !== false).length : null;
  });
}
