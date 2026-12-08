import { Component, DestroyRef, Injector, computed, inject, resource, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { Router, RouterLink } from '@angular/router';
import {
  LucideClock,
  LucideEllipsisVertical,
  LucideFilePen,
  LucideRefreshCw,
} from '@lucide/angular';
import { BookingApi } from '../../../data/booking/booking-api';
import { to12h } from '../../../data/booking/booking-ui';
import { queueGroups, waitedFor } from '../../../data/booking/queue';
import { Appointment, CONSULT_TYPES, LATE_MINUTES } from '../../../data/booking/types';
import { valueOf } from '../../../shared/resource-value';
import { todayIst } from '../../../shared/time/ist';
import { Confirm } from '../../../shared/ui/confirm-dialog';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Pill } from '../../../shared/ui/pill';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Skeleton } from '../../../shared/ui/skeleton';
import { StatusChip } from '../../../shared/ui/status-chip';
import { Toast } from '../../../shared/ui/toast';
import { DoctorBookings } from '../data/bookings';
import { DoctorPrescriptions } from '../data/prescriptions';
import { DoctorAppointmentDialog } from '../ui/appointment-dialog';

/**
 * DOC-16: today's queue. Visits move Expected → Waiting (checked in) → With you
 * (called in) → Done. Read once on open and after each action, plus a Refresh
 * button: no live listener, so an open tab costs nothing while idle.
 */
@Component({
  selector: 'app-doctor-queue',
  imports: [
    NgTemplateOutlet,
    PortalPage,
    MatButtonModule,
    MatButtonToggleModule,
    MatMenuModule,
    RouterLink,
    EmptyState,
    Pill,
    Skeleton,
    StatusChip,
    LucideClock,
    LucideEllipsisVertical,
    LucideFilePen,
    LucideRefreshCw,
  ],
  template: `
    <app-portal-page title="Today" [description]="subtitle()">
      <div actions class="flex flex-wrap gap-2">
        <button
          matButton="outlined"
          type="button"
          (click)="rows.reload()"
          [disabled]="rows.isLoading()"
        >
          <svg lucideRefreshCw matButtonIcon [size]="16" aria-hidden="true"></svg>Refresh
        </button>
        @if (place()) {
          <button matButton="outlined" type="button" [matMenuTriggerFor]="late">
            <svg lucideClock matButtonIcon [size]="16" aria-hidden="true"></svg>Running late
          </button>
          <mat-menu #late="matMenu">
            <p class="menu-note">Tell everyone still waiting at {{ placeName() }}:</p>
            @for (m of lateMinutes; track m) {
              <button mat-menu-item type="button" (click)="tellLate(m)">
                About {{ m }} min late
              </button>
            }
          </mat-menu>
        }
      </div>

      @if (places().length > 1) {
        <mat-button-toggle-group
          [value]="place()"
          (change)="chosen.set($event.value)"
          aria-label="Place"
          class="justify-self-start"
        >
          @for (p of places(); track p.id) {
            <mat-button-toggle [value]="p.id">{{ p.name }} ({{ p.count }})</mat-button-toggle>
          }
        </mat-button-toggle-group>
      }

      @if (rows.isLoading() && !rows.hasValue()) {
        <app-skeleton label="Loading today's appointments" [rows]="4" />
      } @else if (rows.error()) {
        <app-empty-state framed tone="error" title="Today's list could not be loaded">
          <button matButton="outlined" type="button" (click)="rows.reload()">Retry</button>
        </app-empty-state>
      } @else if (!total()) {
        <app-empty-state
          framed
          title="No appointments today"
          message="Walk-ins and phone bookings you add in the Calendar show up here too."
        >
          <a matButton="outlined" routerLink="/doctor/calendar">Open calendar</a>
        </app-empty-state>
      } @else {
        @let g = groups();
        @if (g.withDoctor.length) {
          <section aria-labelledby="q-in" class="group">
            <h2 id="q-in" class="group-h">With you</h2>
            <ul class="rows">
              @for (a of g.withDoctor; track a.id) {
                <li class="row now">
                  <ng-container *ngTemplateOutlet="who; context: { $implicit: a }" />
                  <div class="acts">
                    <button
                      matButton="outlined"
                      type="button"
                      (click)="writeRx(a)"
                      [disabled]="busy() === a.id"
                    >
                      <svg lucideFilePen matButtonIcon [size]="16" aria-hidden="true"></svg
                      >Prescription
                    </button>
                    <button
                      matButton="filled"
                      type="button"
                      (click)="set(a, 'COMPLETED')"
                      [disabled]="busy() === a.id"
                    >
                      Done
                    </button>
                  </div>
                </li>
              }
            </ul>
          </section>
        }

        <section aria-labelledby="q-wait" class="group">
          <h2 id="q-wait" class="group-h">
            Waiting <span class="count">{{ g.waiting.length }}</span>
          </h2>
          @if (!g.waiting.length) {
            <p class="m-0 text-sm text-ink-soft">Nobody checked in yet.</p>
          } @else {
            <ol class="rows">
              @for (a of g.waiting; track a.id; let i = $index) {
                <li class="row">
                  <span class="pos" aria-hidden="true">{{ i + 1 }}</span>
                  <ng-container *ngTemplateOutlet="who; context: { $implicit: a }" />
                  <span class="text-sm text-ink-soft">{{ waited(a) }}</span>
                  <div class="acts">
                    <button
                      matButton="filled"
                      type="button"
                      (click)="call(a)"
                      [disabled]="busy() === a.id"
                    >
                      Call in
                    </button>
                    <ng-container *ngTemplateOutlet="more; context: { $implicit: a }" />
                  </div>
                </li>
              }
            </ol>
          }
        </section>

        <section aria-labelledby="q-exp" class="group">
          <h2 id="q-exp" class="group-h">
            Expected <span class="count">{{ g.expected.length }}</span>
          </h2>
          @if (!g.expected.length) {
            <p class="m-0 text-sm text-ink-soft">Everyone booked for today has arrived.</p>
          } @else {
            <ul class="rows">
              @for (a of g.expected; track a.id) {
                <li class="row">
                  <ng-container *ngTemplateOutlet="who; context: { $implicit: a }" />
                  <div class="acts">
                    <button
                      matButton="outlined"
                      type="button"
                      (click)="set(a, 'CHECKED_IN')"
                      [disabled]="busy() === a.id"
                    >
                      Arrived
                    </button>
                    <button matButton type="button" (click)="call(a)" [disabled]="busy() === a.id">
                      Call in
                    </button>
                    <ng-container *ngTemplateOutlet="more; context: { $implicit: a }" />
                  </div>
                </li>
              }
            </ul>
          }
        </section>

        @if (g.unconfirmed.length) {
          <section aria-labelledby="q-unc" class="group">
            <h2 id="q-unc" class="group-h">Not confirmed yet</h2>
            <ul class="rows">
              @for (a of g.unconfirmed; track a.id) {
                <li class="row">
                  <ng-container *ngTemplateOutlet="who; context: { $implicit: a }" />
                  <div class="acts">
                    <app-status-chip [status]="a.status" />
                    <a matButton routerLink="/doctor/requests">Requests</a>
                  </div>
                </li>
              }
            </ul>
          </section>
        }

        @if (g.done.length) {
          <section aria-labelledby="q-done" class="group">
            <h2 id="q-done" class="group-h">
              Done <span class="count">{{ g.done.length }}</span>
            </h2>
            <ul class="rows">
              @for (a of g.done; track a.id) {
                <li class="row muted">
                  <ng-container *ngTemplateOutlet="who; context: { $implicit: a }" />
                  <div class="acts">
                    <app-status-chip [status]="a.status" />
                    @if (a.status === 'COMPLETED') {
                      <button
                        matButton
                        type="button"
                        (click)="writeRx(a)"
                        [disabled]="busy() === a.id"
                      >
                        Prescription
                      </button>
                    }
                  </div>
                </li>
              }
            </ul>
          </section>
        }
        @if (g.dropped) {
          <p class="m-0 text-sm text-ink-soft">
            {{ g.dropped }} cancelled or expired {{ g.dropped === 1 ? 'booking' : 'bookings' }} not
            shown.
          </p>
        }
      }

      <ng-template #who let-a>
        <button type="button" class="who" (click)="open(a)">
          <span class="time">{{ hhmm(a.start) }}</span>
          <span class="grid min-w-0">
            <span class="name">{{ a.patientName }}</span>
            <span class="meta">
              {{ type(a) }}
              @if (a.note) {
                · {{ a.note }}
              }
            </span>
          </span>
        </button>
        @if (a.source === 'walk-in') {
          <app-pill tone="muted">Walk-in</app-pill>
        }
        @if (a.payment.mode === 'clinic' && a.payment.amount > 0 && !a.payment.verifiedAt) {
          <app-pill tone="warn">Collect ₹{{ a.payment.amount }}</app-pill>
        }
      </ng-template>

      <ng-template #more let-a>
        <button
          matIconButton
          type="button"
          [matMenuTriggerFor]="m"
          [attr.aria-label]="'More for ' + a.patientName"
        >
          <svg lucideEllipsisVertical [size]="18" aria-hidden="true"></svg>
        </button>
        <mat-menu #m="matMenu" xPosition="before">
          @if (a.location === 'online' && a.meetingLink) {
            <a mat-menu-item [href]="a.meetingLink" target="_blank" rel="noopener">Join video</a>
          }
          <button mat-menu-item type="button" (click)="open(a)">Details</button>
          <a mat-menu-item [routerLink]="['/doctor/patients', a.patientId]">Patient chart</a>
          <button mat-menu-item type="button" (click)="noShow(a)">Did not come</button>
        </mat-menu>
      </ng-template>
    </app-portal-page>
  `,
  styles: `
    .group {
      display: grid;
      gap: 0.5rem;
    }
    .group-h {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin: 0.5rem 0 0;
      font-size: 1.25rem;
    }
    .count {
      display: inline-grid;
      place-items: center;
      min-width: 1.5rem;
      height: 1.5rem;
      padding: 0 0.375rem;
      border-radius: 999px;
      background: var(--app-sand-light);
      font-family: var(--app-font-body, inherit);
      font-size: 0.8125rem;
      font-weight: 700;
    }
    .rows {
      display: grid;
      margin: 0;
      padding: 0;
      list-style: none;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
      overflow: hidden;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 0.75rem;
      min-height: 4rem;
      padding: 0.625rem 0.75rem 0.625rem 1rem;
    }
    .row + .row {
      border-top: 1px solid var(--mat-sys-outline-variant);
    }
    .row.now {
      background: color-mix(in srgb, var(--app-olive) 8%, #fff);
      box-shadow: inset 3px 0 0 var(--app-olive);
    }
    .row.muted .name {
      color: var(--app-ink-soft);
    }
    .pos {
      display: inline-grid;
      place-items: center;
      width: 1.75rem;
      height: 1.75rem;
      border-radius: 50%;
      background: var(--app-olive);
      color: #fff;
      font-size: 0.8125rem;
      font-weight: 700;
    }
    .who {
      display: flex;
      align-items: center;
      gap: 0.875rem;
      flex: 1 1 14rem;
      min-width: 0;
      min-height: 44px;
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .who:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 2px;
      border-radius: 6px;
    }
    .time {
      flex: none;
      width: 4.75rem;
      font-variant-numeric: tabular-nums;
      font-weight: 600;
      color: var(--app-olive-dark);
    }
    .name {
      font-weight: 600;
    }
    .meta {
      overflow: hidden;
      font-size: 0.875rem;
      color: var(--app-ink-soft);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .acts {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      margin-left: auto;
    }
    .menu-note {
      max-width: 16rem;
      margin: 0;
      padding: 0.5rem 1rem;
      font-size: 0.8125rem;
      color: var(--app-ink-soft);
    }
  `,
})
export class DoctorQueuePage {
  private readonly bookings = inject(DoctorBookings);
  private readonly api = inject(BookingApi);
  private readonly rx = inject(DoctorPrescriptions);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly confirm = inject(Confirm);
  private readonly toast = inject(Toast);
  protected readonly lateMinutes = LATE_MINUTES;
  protected readonly hhmm = to12h;

  /** Re-render "waiting N min" every minute (no reads). */
  private readonly now = signal(new Date());
  constructor() {
    if (typeof window !== 'undefined') {
      const t = setInterval(() => this.now.set(new Date()), 60_000);
      inject(DestroyRef).onDestroy(() => clearInterval(t));
    }
  }

  protected readonly rows = resource({
    loader: () => this.bookings.onDays([todayIst()]),
  });
  protected readonly busy = signal<string | null>(null);
  protected readonly chosen = signal<string | null>(null);

  protected readonly places = computed(() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    for (const a of valueOf(this.rows) ?? []) {
      const p = map.get(a.location) ?? { id: a.location, name: a.locationName, count: 0 };
      p.count++;
      map.set(a.location, p);
    }
    return [...map.values()].sort((a, b) => b.count - a.count);
  });
  protected readonly place = computed(() => {
    const ids = this.places().map((p) => p.id);
    const c = this.chosen();
    return c && ids.includes(c) ? c : (ids[0] ?? null);
  });
  protected readonly placeName = computed(
    () => this.places().find((p) => p.id === this.place())?.name ?? '',
  );
  private readonly here = computed(() =>
    (valueOf(this.rows) ?? []).filter((a) => a.location === this.place()),
  );
  protected readonly groups = computed(() => queueGroups(this.here()));
  protected readonly total = computed(() => this.here().length);
  protected readonly subtitle = computed(() => {
    const g = this.groups();
    const left = g.waiting.length + g.expected.length + g.withDoctor.length;
    return this.total()
      ? `${left} still to see · ${g.done.filter((a) => a.status === 'COMPLETED').length} seen`
      : 'Check patients in, call them in, and let the rest know if you are running late.';
  });

  protected waited(a: Appointment): string {
    const w = waitedFor(a, this.now());
    if (!w) return 'Waiting';
    return w === '0 min' ? 'Just arrived' : `Waiting ${w}`;
  }

  protected type(a: Appointment): string {
    return CONSULT_TYPES[a.type] ?? a.type;
  }

  protected set(a: Appointment, status: 'CHECKED_IN' | 'COMPLETED' | 'NO_SHOW'): Promise<void> {
    const msg = {
      CHECKED_IN: 'Checked in.',
      COMPLETED: 'Marked done.',
      NO_SHOW: 'Marked as not come.',
    };
    return this.run(a, () => this.api.setVisitStatus(a.id, status), msg[status]);
  }

  protected call(a: Appointment): Promise<void> {
    return this.run(
      a,
      () => this.api.callIn(a.id),
      a.patientAccountUid ? `${a.patientName} has been told to come in.` : 'Called in.',
    );
  }

  protected async noShow(a: Appointment): Promise<void> {
    const ok = await this.confirm.ask({
      title: `${a.patientName} did not come?`,
      message: 'The visit is marked as a no-show. This cannot be undone.',
      confirmLabel: 'Mark no-show',
      destructive: true,
    });
    if (ok) await this.set(a, 'NO_SHOW');
  }

  protected async tellLate(minutes: number): Promise<void> {
    const p = this.place();
    if (!p) return;
    try {
      const { notified } = await this.api.runningLate(p, minutes);
      this.toast.ok(
        notified
          ? `Told ${notified} waiting ${notified === 1 ? 'patient' : 'patients'}.`
          : 'Nobody is waiting, so no one was told.',
      );
    } catch (err) {
      this.toast.error(err, 'The notice could not be sent.');
    }
  }

  protected async writeRx(a: Appointment): Promise<void> {
    this.busy.set(a.id);
    try {
      const id = await this.rx.draftForVisit(a);
      await this.router.navigate(['/doctor/rx', id]);
    } catch (err) {
      this.toast.error(err, 'Could not start the prescription.');
    } finally {
      this.busy.set(null);
    }
  }

  protected open(a: Appointment): void {
    this.dialog
      .open(DoctorAppointmentDialog, {
        data: a,
        injector: this.injector,
        width: '36rem',
        maxWidth: '96vw',
      })
      .afterClosed()
      .subscribe((changed?: boolean | 'again') => changed && this.rows.reload());
  }

  private async run(a: Appointment, act: () => Promise<unknown>, ok: string): Promise<void> {
    this.busy.set(a.id);
    try {
      await act();
      this.toast.ok(ok);
      this.rows.reload();
    } catch (err) {
      this.toast.error(err);
      this.rows.reload();
    } finally {
      this.busy.set(null);
    }
  }
}
