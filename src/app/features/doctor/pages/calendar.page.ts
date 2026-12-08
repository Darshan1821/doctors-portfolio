import { Component, Injector, computed, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { LucideChevronLeft, LucideChevronRight, LucideUserPlus } from '@lucide/angular';
import { dayLabel, to12h } from '../../../data/booking/booking-ui';
import { dayOfWeek } from '../../../data/booking/slots';
import { ACTIVE_STATUSES, Appointment } from '../../../data/booking/types';
import { valueOf } from '../../../shared/resource-value';
import { addDays, dayRange, todayIst } from '../../../shared/time/ist';
import { EmptyState } from '../../../shared/ui/empty-state';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Skeleton } from '../../../shared/ui/skeleton';
import { STATUS_META, StatusChip } from '../../../shared/ui/status-chip';
import { DoctorBookings } from '../data/bookings';
import { DoctorWorkspace } from '../data/workspace';
import { DoctorAppointmentDialog } from '../ui/appointment-dialog';
import { WalkInDialog, WalkInDialogData } from '../ui/walk-in-dialog';
import { WorkspaceGate } from '../ui/workspace-gate';

type View = 'day' | 'week' | 'month';

/** Monday of the week containing `date`. */
const monday = (date: string) => addDays(date, -((dayOfWeek(date) + 6) % 7));

/**
 * DOC-13, DOC-14: the doctor's day, week and month, by clinic and status.
 * Click an appointment to confirm, move, cancel or mark the visit.
 */
@Component({
  selector: 'app-doctor-calendar',
  imports: [
    PortalPage,
    WorkspaceGate,
    FormsModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatSelectModule,
    MatSlideToggleModule,
    EmptyState,
    Skeleton,
    StatusChip,
    LucideChevronLeft,
    LucideChevronRight,
    LucideUserPlus,
  ],
  template: `
    <app-portal-page title="Calendar">
      <button matButton="filled" type="button" actions (click)="walkIn({})">
        <svg lucideUserPlus matButtonIcon [size]="18" aria-hidden="true"></svg>Walk-in / phone
        booking
      </button>
      <app-workspace-gate>
        <div class="toolbar">
          <div class="flex items-center gap-1">
            <button matIconButton type="button" (click)="move(-1)" aria-label="Previous">
              <svg lucideChevronLeft [size]="20" aria-hidden="true"></svg>
            </button>
            <button matButton="outlined" type="button" (click)="anchor.set(today)">Today</button>
            <button matIconButton type="button" (click)="move(1)" aria-label="Next">
              <svg lucideChevronRight [size]="20" aria-hidden="true"></svg>
            </button>
            <h2 class="m-0 ml-2 text-xl" aria-live="polite">{{ heading() }}</h2>
          </div>
          <mat-button-toggle-group
            [value]="view()"
            (change)="view.set($event.value)"
            aria-label="Calendar view"
            hideSingleSelectionIndicator
          >
            <mat-button-toggle value="day">Day</mat-button-toggle>
            <mat-button-toggle value="week">Week</mat-button-toggle>
            <mat-button-toggle value="month">Month</mat-button-toggle>
          </mat-button-toggle-group>
        </div>
        <div class="flex flex-wrap items-center gap-4">
          <mat-form-field subscriptSizing="dynamic" class="where">
            <mat-label>Location</mat-label>
            <mat-select [ngModel]="place()" (ngModelChange)="place.set($event)" name="place">
              <mat-option value="">All</mat-option>
              @for (l of locations(); track l.id) {
                <mat-option [value]="l.id">{{ l.name }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <mat-slide-toggle [checked]="showClosed()" (change)="showClosed.set($event.checked)"
            >Show cancelled and declined</mat-slide-toggle
          >
        </div>

        @if (rows.isLoading() && !rows.hasValue()) {
          <app-skeleton label="Loading appointments" [rows]="5" />
        } @else if (rows.error()) {
          <app-empty-state framed tone="error" title="Appointments could not be loaded">
            <button matButton="outlined" type="button" (click)="rows.reload()">Retry</button>
          </app-empty-state>
        } @else {
          @switch (view()) {
            @case ('day') {
              <ul class="list">
                @for (a of byDay().get(anchor()) ?? []; track a.id) {
                  <li>
                    <button type="button" class="item" [class.off]="closed(a)" (click)="open(a)">
                      <span class="time">{{ to12h(a.start) }}</span>
                      <span class="grid min-w-0 flex-1 text-left">
                        <span class="font-semibold">{{ a.patientName }}</span>
                        <span class="text-sm text-ink-soft"
                          >{{ a.locationName }}{{ a.note ? ' · ' + a.note : '' }}</span
                        >
                      </span>
                      <app-status-chip [status]="a.status" />
                    </button>
                  </li>
                } @empty {
                  <app-empty-state framed title="Nothing booked" message="A free day so far." />
                }
              </ul>
            }
            @case ('week') {
              <div class="week">
                @for (d of days(); track d) {
                  <section class="col" [class.today]="d === today" [attr.aria-label]="long(d)">
                    <button type="button" class="col-head" (click)="openDay(d)">
                      {{ short(d) }}
                    </button>
                    @for (a of byDay().get(d) ?? []; track a.id) {
                      <button
                        type="button"
                        class="mini"
                        [class.off]="closed(a)"
                        [attr.data-tone]="tone(a)"
                        (click)="open(a)"
                      >
                        <span class="font-semibold">{{ to12h(a.start) }}</span> {{ a.patientName }}
                      </button>
                    } @empty {
                      <span class="text-sm text-ink-soft">—</span>
                    }
                  </section>
                }
              </div>
            }
            @case ('month') {
              <div class="month" role="grid" [attr.aria-label]="heading()">
                @for (n of weekdayNames; track n) {
                  <span class="dow" role="columnheader">{{ n }}</span>
                }
                @for (d of days(); track d) {
                  <button
                    type="button"
                    class="cell"
                    role="gridcell"
                    [class.outside]="d.slice(0, 7) !== anchor().slice(0, 7)"
                    [class.today]="d === today"
                    (click)="openDay(d)"
                    [attr.aria-label]="long(d) + ': ' + count(d) + ' appointments'"
                  >
                    <span class="num">{{ +d.slice(8) }}</span>
                    @if (count(d)) {
                      <span class="count">{{ count(d) }}</span>
                    }
                  </button>
                }
              </div>
            }
          }
        }
      </app-workspace-gate>
    </app-portal-page>
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
    }
    .where {
      width: 16rem;
    }
    .list {
      display: grid;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .item {
      display: flex;
      width: 100%;
      align-items: center;
      gap: 1rem;
      padding: 0.875rem 1.25rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
      color: var(--app-ink);
      font: inherit;
      cursor: pointer;
    }
    .item:hover,
    .mini:hover,
    .cell:hover {
      border-color: var(--app-olive);
    }
    .time {
      min-width: 4.5rem;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      color: var(--app-olive-dark);
    }
    .off,
    .off .time {
      color: var(--app-ink-soft);
      text-decoration: line-through;
    }
    .week {
      display: grid;
      gap: 0.5rem;
    }
    @media (min-width: 900px) {
      .week {
        grid-template-columns: repeat(7, minmax(0, 1fr));
      }
    }
    .col {
      display: grid;
      align-content: start;
      gap: 0.375rem;
      min-height: 6rem;
      padding: 0.5rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-md);
      background: #fff;
      min-width: 0;
    }
    .col.today {
      border-color: var(--app-olive);
      box-shadow: inset 0 3px 0 var(--app-olive);
    }
    .col-head {
      justify-self: start;
      padding: 0;
      border: 0;
      background: none;
      font: inherit;
      font-weight: 700;
      color: var(--app-olive-dark);
      cursor: pointer;
    }
    .mini {
      display: block;
      width: 100%;
      padding: 0.25rem 0.5rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-left: 3px solid var(--tone, var(--app-olive));
      border-radius: var(--app-radius-sm, 6px);
      background: #fff;
      font: inherit;
      font-size: 0.8125rem;
      text-align: left;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      cursor: pointer;
    }
    /* Touch-sized on phones; compact in the desktop week grid. */
    @media (max-width: 899.98px) {
      .col-head,
      .mini {
        min-height: 44px;
      }
      .mini {
        padding-block: 0.625rem;
      }
    }
    .mini[data-tone='warn'] {
      --tone: var(--app-gold, #c8a24a);
    }
    .mini[data-tone='info'] {
      --tone: #4a6fa5;
    }
    .mini[data-tone='danger'],
    .mini[data-tone='muted'] {
      --tone: var(--app-ink-soft);
    }
    .month {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 0.25rem;
    }
    .dow {
      padding: 0.25rem;
      font-size: 0.75rem;
      font-weight: 700;
      text-align: center;
      color: var(--app-ink-soft);
    }
    .cell {
      display: grid;
      align-content: space-between;
      justify-items: start;
      min-height: 4.5rem;
      padding: 0.375rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-md);
      background: #fff;
      font: inherit;
      cursor: pointer;
    }
    .cell.outside {
      opacity: 0.45;
    }
    .cell.today {
      border-color: var(--app-olive);
      box-shadow: inset 0 0 0 1px var(--app-olive);
    }
    .count {
      justify-self: end;
      min-width: 1.5rem;
      padding: 0 0.375rem;
      border-radius: 999px;
      background: var(--app-olive);
      color: #fff;
      font-size: 0.75rem;
      font-weight: 700;
      text-align: center;
    }
  `,
})
export class DoctorCalendarPage {
  private readonly bookings = inject(DoctorBookings);
  private readonly ws = inject(DoctorWorkspace);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);

  protected readonly today = todayIst();
  protected readonly to12h = to12h;
  protected readonly weekdayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  protected readonly view = signal<View>('week');
  protected readonly anchor = signal(this.today);
  protected readonly place = signal('');
  protected readonly showClosed = signal(false);

  protected readonly days = computed(() => {
    const a = this.anchor();
    switch (this.view()) {
      case 'day':
        return [a];
      case 'week':
        return dayRange(monday(a), 7);
      case 'month': {
        const first = monday(`${a.slice(0, 7)}-01`);
        return dayRange(first, 42);
      }
    }
  });

  protected readonly rows = resource({
    params: () => (this.ws.uid() ? this.days() : undefined),
    loader: ({ params }) => this.bookings.onDays(params),
  });

  protected readonly locations = computed(() => {
    const seen = new Map<string, string>();
    for (const a of valueOf(this.rows) ?? []) seen.set(a.location, a.locationName);
    return [...seen].map(([id, name]) => ({ id, name }));
  });

  protected readonly byDay = computed(() => {
    const map = new Map<string, Appointment[]>();
    for (const a of valueOf(this.rows) ?? []) {
      if (this.place() && a.location !== this.place()) continue;
      if (
        !this.showClosed() &&
        this.closed(a) &&
        a.status !== 'COMPLETED' &&
        a.status !== 'NO_SHOW'
      )
        continue;
      map.set(a.date, [...(map.get(a.date) ?? []), a]);
    }
    return map;
  });

  protected readonly heading = computed(() => {
    const a = this.anchor();
    switch (this.view()) {
      case 'day':
        return dayLabel(a, { weekday: 'long', month: 'long', year: 'numeric' });
      case 'week': {
        const d = this.days();
        return `${dayLabel(d[0], { weekday: undefined })} – ${dayLabel(d[6], { weekday: undefined, year: 'numeric' })}`;
      }
      case 'month':
        return dayLabel(a, { weekday: undefined, day: undefined, month: 'long', year: 'numeric' });
    }
  });

  protected closed(a: Appointment): boolean {
    return !ACTIVE_STATUSES.includes(a.status);
  }
  protected tone(a: Appointment): string {
    return STATUS_META[a.status]?.tone ?? 'muted';
  }
  protected count(d: string): number {
    return this.byDay().get(d)?.length ?? 0;
  }
  protected short(d: string): string {
    return dayLabel(d, { month: undefined });
  }
  protected long(d: string): string {
    return dayLabel(d, { weekday: 'long', month: 'long' });
  }

  protected move(step: -1 | 1): void {
    const a = this.anchor();
    if (this.view() === 'day') this.anchor.set(addDays(a, step));
    else if (this.view() === 'week') this.anchor.set(addDays(a, 7 * step));
    else {
      const [y, m] = a.split('-').map(Number);
      const next = new Date(Date.UTC(y, m - 1 + step, 1));
      this.anchor.set(next.toISOString().slice(0, 10));
    }
  }

  protected openDay(d: string): void {
    this.anchor.set(d);
    this.view.set('day');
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
      .subscribe((result?: boolean | 'again') => {
        if (result === 'again')
          this.walkIn({ patientId: a.patientId, patientName: a.patientName, location: a.location });
        else if (result) this.rows.reload();
      });
  }

  protected walkIn(preset: Partial<WalkInDialogData> = {}): void {
    const data: WalkInDialogData = {
      date: this.view() === 'day' ? this.anchor() : this.today,
      ...preset,
    };
    this.dialog
      .open(WalkInDialog, { data, injector: this.injector, width: '40rem', maxWidth: '96vw' })
      .afterClosed()
      .subscribe((changed) => changed && this.rows.reload());
  }
}
