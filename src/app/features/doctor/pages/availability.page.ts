import { valueOf } from '../../../shared/resource-value';
import { Component, Injector, computed, effect, inject, resource, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTabsModule } from '@angular/material/tabs';
import { LucideCopy, LucidePlus, LucideTrash2 } from '@lucide/angular';
import { FirestoreData, ID } from '../../../data/firestore-data';
import { Clinic, ClinicHoliday } from '../../../data/models';
import { Confirm } from '../../../shared/ui/confirm-dialog';
import { EmptyState } from '../../../shared/ui/empty-state';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Skeleton } from '../../../shared/ui/skeleton';
import { Toast } from '../../../shared/ui/toast';
import { Leave, Session, WeeklySchedule } from '../data/doctor-models';
import { DoctorWorkspace } from '../data/workspace';
import { WorkspaceGate } from '../ui/workspace-gate';
import { DoctorBookings } from '../data/bookings';
import { LeaveConflictsDialog, findConflicts } from '../ui/leave-conflicts-dialog';
import {
  DAY_KEYS,
  DAY_NAMES,
  DayKey,
  emptyWeek,
  findProblems,
  istToday,
  leaveLabel,
} from './availability-rules';

type Week = Record<DayKey, Session[]>;

/** DOC-10, DOC-11: weekly hours per clinic (and online), and time off. */
@Component({
  selector: 'app-doctor-availability',
  imports: [
    PortalPage,
    WorkspaceGate,
    FormsModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatTabsModule,
    Skeleton,
    EmptyState,
    LucidePlus,
    LucideTrash2,
    LucideCopy,
  ],
  template: `
    <app-portal-page
      title="Availability"
      description="Your weekly hours at each clinic and online, and days you are away. Patients only see free slots inside these hours."
    >
      <app-workspace-gate>
        <mat-tab-group mat-stretch-tabs="false" animationDuration="150ms">
          <mat-tab label="Weekly hours">
            <div class="grid gap-4 pt-5">
              @if (!locations().length) {
                <app-empty-state
                  framed
                  title="Choose your clinics first"
                  message="Pick the clinics you consult at (or turn on online consultations) under Practice."
                />
              } @else {
                <mat-button-toggle-group
                  [value]="location()"
                  (change)="selectLocation($event.value)"
                  aria-label="Location"
                  class="locations"
                >
                  @for (l of locations(); track l.id) {
                    <mat-button-toggle [value]="l.id">{{ l.name }}</mat-button-toggle>
                  }
                </mat-button-toggle-group>

                @if (schedules.isLoading() && !schedules.hasValue()) {
                  <app-skeleton label="Loading hours" [rows]="5" />
                } @else {
                  <section class="panel" [attr.aria-label]="'Hours at ' + locationName()">
                    <div class="settings">
                      <mat-slide-toggle [checked]="active()" (change)="active.set($event.checked)"
                        >Taking bookings here</mat-slide-toggle
                      >
                      <mat-form-field subscriptSizing="dynamic" class="w-40">
                        <mat-label>Slot length</mat-label>
                        <mat-select [value]="slot()" (selectionChange)="slot.set($event.value)">
                          @for (m of [10, 15, 20, 30, 45, 60]; track m) {
                            <mat-option [value]="m">{{ m }} minutes</mat-option>
                          }
                        </mat-select>
                      </mat-form-field>
                      <mat-form-field subscriptSizing="dynamic" class="w-40">
                        <mat-label>Gap between slots</mat-label>
                        <mat-select [value]="buffer()" (selectionChange)="buffer.set($event.value)">
                          @for (m of [0, 5, 10, 15]; track m) {
                            <mat-option [value]="m">{{ m ? m + ' minutes' : 'None' }}</mat-option>
                          }
                        </mat-select>
                      </mat-form-field>
                    </div>

                    <ul class="days">
                      @for (d of days; track d) {
                        <li class="day">
                          <span class="day-name">{{ dayName(d) }}</span>
                          <div class="sessions">
                            @for (s of week()[d]; track $index; let i = $index) {
                              <div class="session">
                                <mat-form-field subscriptSizing="dynamic">
                                  <mat-label>From</mat-label>
                                  <input
                                    matInput
                                    type="time"
                                    [ngModel]="s.from"
                                    (ngModelChange)="setTime(d, i, 'from', $event)"
                                  />
                                </mat-form-field>
                                <mat-form-field subscriptSizing="dynamic">
                                  <mat-label>To</mat-label>
                                  <input
                                    matInput
                                    type="time"
                                    [ngModel]="s.to"
                                    (ngModelChange)="setTime(d, i, 'to', $event)"
                                  />
                                </mat-form-field>
                                <button
                                  matIconButton
                                  type="button"
                                  (click)="removeSession(d, i)"
                                  [attr.aria-label]="'Remove ' + dayName(d) + ' session ' + (i + 1)"
                                >
                                  <svg lucideTrash2 [size]="18" aria-hidden="true"></svg>
                                </button>
                              </div>
                            } @empty {
                              <span class="closed">Closed</span>
                            }
                          </div>
                          <div class="day-actions">
                            <button matButton type="button" (click)="addSession(d)">
                              <svg lucidePlus matButtonIcon [size]="16" aria-hidden="true"></svg>
                              Add hours
                            </button>
                            @if (d === '1' && week()['1'].length) {
                              <button matButton type="button" (click)="copyMonday()">
                                <svg lucideCopy matButtonIcon [size]="16" aria-hidden="true"></svg>
                                Copy to Tue–Sat
                              </button>
                            }
                          </div>
                        </li>
                      }
                    </ul>

                    @if (problems().length) {
                      <ul class="problems" role="alert">
                        @for (p of problems(); track p) {
                          <li>{{ p }}</li>
                        }
                      </ul>
                    }
                    <div class="actions">
                      <button
                        matButton="filled"
                        type="button"
                        (click)="saveSchedule()"
                        [disabled]="saving()"
                      >
                        {{ saving() ? 'Saving…' : 'Save hours for ' + locationName() }}
                      </button>
                    </div>
                  </section>
                }
              }
            </div>
          </mat-tab>

          <mat-tab label="Time off">
            <div class="grid gap-4 pt-5">
              <form class="panel" (submit)="addLeave($event)" novalidate aria-labelledby="add-off">
                <h2 id="add-off" class="m-0 text-xl">Add time off</h2>
                <div class="leave-grid">
                  <mat-form-field>
                    <mat-label>From</mat-label>
                    <input matInput type="date" name="from" [(ngModel)]="leaveFrom" [min]="today" />
                  </mat-form-field>
                  <mat-form-field>
                    <mat-label>To</mat-label>
                    <input
                      matInput
                      type="date"
                      name="to"
                      [(ngModel)]="leaveTo"
                      [min]="leaveFrom || today"
                    />
                  </mat-form-field>
                  <mat-form-field>
                    <mat-label>Where</mat-label>
                    <mat-select name="where" [(ngModel)]="leaveWhere">
                      <mat-option value="">Everywhere</mat-option>
                      @for (l of locations(); track l.id) {
                        <mat-option [value]="l.id">{{ l.name }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                </div>
                <mat-slide-toggle name="part" [(ngModel)]="partDay"
                  >Only part of the day</mat-slide-toggle
                >
                @if (partDay) {
                  <div class="leave-grid">
                    <mat-form-field>
                      <mat-label>From time</mat-label>
                      <input matInput type="time" name="st" [(ngModel)]="leaveStart" />
                    </mat-form-field>
                    <mat-form-field>
                      <mat-label>To time</mat-label>
                      <input matInput type="time" name="et" [(ngModel)]="leaveEnd" />
                    </mat-form-field>
                  </div>
                }
                <p class="m-0 text-sm text-ink-soft">
                  Patients see these times as unavailable; no reason is shown. Existing bookings in
                  this period are not changed: reschedule them from your calendar.
                </p>
                @if (leaveError()) {
                  <p class="m-0 text-sm text-error" role="alert">{{ leaveError() }}</p>
                }
                <div class="actions">
                  <button matButton="filled" type="submit" [disabled]="saving()">
                    Add time off
                  </button>
                </div>
              </form>

              @if (leaves.isLoading() && !leaves.hasValue()) {
                <app-skeleton label="Loading time off" [rows]="3" />
              } @else if (!upcoming().length) {
                <app-empty-state framed title="No time off planned" />
              } @else {
                <ul class="panel leaves" aria-label="Upcoming time off">
                  @for (l of upcoming(); track l.id) {
                    <li>
                      <span class="flex-1">{{ label(l) }}</span>
                      <button
                        matButton
                        type="button"
                        (click)="showConflicts(l)"
                        [attr.aria-label]="'Bookings during ' + label(l)"
                      >
                        Bookings
                      </button>
                      <button
                        matButton
                        type="button"
                        (click)="removeLeave(l)"
                        [attr.aria-label]="'Remove time off ' + label(l)"
                      >
                        <svg lucideTrash2 matButtonIcon [size]="16" aria-hidden="true"></svg>Remove
                      </button>
                    </li>
                  }
                </ul>
              }

              @if (clinicHolidays().length) {
                <section class="panel" aria-labelledby="ch">
                  <div class="grid gap-1">
                    <h2 id="ch" class="m-0 text-xl">Clinic holidays</h2>
                    <p class="m-0 text-sm text-ink-soft">
                      Set by the clinic; nobody can book you there on these days.
                    </p>
                  </div>
                  <ul class="leaves">
                    @for (h of clinicHolidays(); track h.key) {
                      <li>
                        <span
                          ><strong>{{ prettyDate(h.date) }}</strong> · {{ h.name }} ·
                          {{ h.clinic }}</span
                        >
                      </li>
                    }
                  </ul>
                </section>
              }
            </div>
          </mat-tab>
        </mat-tab-group>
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
    .locations {
      flex-wrap: wrap;
      justify-self: start;
    }
    .settings {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 1rem 1.5rem;
    }
    .days {
      display: grid;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .day {
      display: grid;
      gap: 0.5rem 1rem;
      padding: 0.75rem 0;
      border-top: 1px solid var(--mat-sys-outline-variant);
    }
    @media (min-width: 900px) {
      .day {
        grid-template-columns: 7rem 1fr auto;
        align-items: start;
      }
    }
    .day-name {
      font-weight: 700;
      padding-top: 0.75rem;
    }
    .sessions {
      display: grid;
      gap: 0.5rem;
    }
    .session {
      display: grid;
      grid-template-columns: 1fr 1fr auto;
      gap: 0.5rem;
      align-items: center;
      max-width: 28rem;
    }
    .closed {
      padding-top: 0.75rem;
      color: var(--app-ink-soft);
    }
    .day-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem;
    }
    .problems {
      margin: 0;
      padding: 0.75rem 1rem 0.75rem 2rem;
      border-radius: var(--app-radius-md);
      background: color-mix(in srgb, var(--mat-sys-error) 8%, white);
      color: var(--mat-sys-error);
    }
    .actions {
      display: flex;
      justify-content: flex-end;
    }
    .leave-grid {
      display: grid;
      gap: 0 1rem;
    }
    @media (min-width: 640px) {
      .leave-grid {
        grid-template-columns: repeat(3, 1fr);
      }
    }
    .leaves {
      margin: 0;
      list-style: none;
      gap: 0;
      padding-block: 0.5rem;
    }
    .leaves li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      min-height: 52px;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    .leaves li:last-child {
      border-bottom: 0;
    }
  `,
})
export class DoctorAvailabilityPage {
  private readonly ws = inject(DoctorWorkspace);
  private readonly bookings = inject(DoctorBookings);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly data = inject(FirestoreData);
  private readonly toast = inject(Toast);
  private readonly confirm = inject(Confirm);

  protected readonly days = DAY_KEYS;
  protected readonly dayName = (d: DayKey) => DAY_NAMES[d];
  protected readonly today = istToday();

  private readonly clinics = resource({ loader: () => this.data.cachedList<Clinic>('clinics') });
  protected readonly schedules = resource({
    params: () => this.ws.id() || undefined,
    loader: () => this.data.cachedList<WeeklySchedule>(this.ws.path('schedules')),
  });
  protected readonly leaves = resource({
    params: () => this.ws.id() || undefined,
    loader: () => this.data.cachedList<Leave>(this.ws.path('leaves')),
  });

  /** The doctor's chosen clinics, then "Online" when they offer it. */
  protected readonly locations = computed(() => {
    const p = valueOf(this.ws.profile);
    if (!p) return [];
    const names = new Map((valueOf(this.clinics) ?? []).map((c) => [c.id, c.name]));
    const list = p.clinicIds.map((id) => ({ id, name: names.get(id) ?? 'Clinic' }));
    if (p.fees?.['online'] !== undefined) list.push({ id: 'online', name: 'Online' });
    return list;
  });
  protected readonly location = signal('');
  protected readonly locationName = computed(
    () => this.locations().find((l) => l.id === this.location())?.name ?? '',
  );

  protected readonly week = signal<Week>(emptyWeek());
  protected readonly slot = signal(15);
  protected readonly buffer = signal(0);
  protected readonly active = signal(true);
  protected readonly saving = signal(false);
  protected readonly problems = computed(() =>
    findProblems(this.week(), this.location(), this.otherSchedules(), this.locationNames()),
  );
  private readonly locationNames = computed(
    () => new Map(this.locations().map((l) => [l.id, l.name])),
  );
  private readonly otherSchedules = computed(() =>
    (valueOf(this.schedules) ?? []).filter((s) => s.id !== this.location() && s.active !== false),
  );

  // Time off form (template-driven: a handful of plain fields).
  protected leaveFrom = '';
  protected leaveTo = '';
  protected leaveWhere = '';
  protected partDay = false;
  protected leaveStart = '';
  protected leaveEnd = '';
  protected readonly leaveError = signal('');
  protected readonly upcoming = computed(() =>
    (valueOf(this.leaves) ?? [])
      .filter((l) => l.to >= this.today)
      .sort((a, b) => a.from.localeCompare(b.from)),
  );
  /** Upcoming clinic-wide closures at the doctor's clinics (read-only here). */
  private readonly holidays = resource({
    params: () => valueOf(this.ws.profile)?.clinicIds,
    loader: async ({ params: ids }) =>
      (
        await Promise.all(
          ids.map(async (id) =>
            (
              await this.data.cachedList<ClinicHoliday>(`clinics/${id}/holidays`, {
                where: [[ID, '>=', this.today]],
              })
            ).map((h) => ({
              ...h,
              clinicId: id,
            })),
          ),
        )
      ).flat(),
  });
  protected readonly clinicHolidays = computed(() => {
    const names = this.locationNames();
    return (valueOf(this.holidays) ?? [])
      .filter((h) => h.id >= this.today)
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((h) => ({
        key: `${h.clinicId}_${h.id}`,
        date: h.id,
        name: h.name,
        clinic: names.get(h.clinicId) ?? 'Clinic',
      }));
  });
  protected prettyDate(iso: string): string {
    return new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  }

  protected label(l: Leave): string {
    return leaveLabel(l, this.locationNames());
  }

  constructor() {
    // Pick the first location once they are known.
    effect(() => {
      const ls = this.locations();
      if (ls.length && !ls.some((l) => l.id === this.location())) this.location.set(ls[0].id);
    });
    // Load the selected location's saved hours.
    effect(() => {
      const id = this.location();
      const saved = (valueOf(this.schedules) ?? []).find((s) => s.id === id);
      this.week.set(saved ? { ...emptyWeek(), ...structuredClone(saved.days) } : emptyWeek());
      this.slot.set(saved?.slotMinutes ?? 15);
      this.buffer.set(saved?.bufferMinutes ?? 0);
      this.active.set(saved?.active ?? true);
    });
  }

  protected selectLocation(id: string): void {
    this.location.set(id);
  }

  protected addSession(d: DayKey): void {
    const last = this.week()[d].at(-1);
    const next: Session = last ? { from: last.to, to: last.to } : { from: '10:00', to: '13:00' };
    this.week.update((w) => ({ ...w, [d]: [...w[d], next] }));
  }
  protected removeSession(d: DayKey, i: number): void {
    this.week.update((w) => ({ ...w, [d]: w[d].filter((_, j) => j !== i) }));
  }
  protected setTime(d: DayKey, i: number, key: 'from' | 'to', value: string): void {
    this.week.update((w) => ({
      ...w,
      [d]: w[d].map((s, j) => (j === i ? { ...s, [key]: value } : s)),
    }));
  }
  protected copyMonday(): void {
    const mon = this.week()['1'];
    this.week.update((w) => {
      const next = { ...w };
      for (const d of ['2', '3', '4', '5', '6'] as DayKey[]) next[d] = mon.map((s) => ({ ...s }));
      return next;
    });
  }

  protected async saveSchedule(): Promise<void> {
    if (this.problems().length) return;
    const id = this.location();
    this.saving.set(true);
    try {
      const days = Object.fromEntries(
        DAY_KEYS.map((d) => [d, [...this.week()[d]].sort((a, b) => a.from.localeCompare(b.from))]),
      );
      await this.data.set(this.ws.path(`schedules/${id}`), {
        kind: id === 'online' ? 'online' : 'clinic',
        days,
        slotMinutes: this.slot(),
        bufferMinutes: this.buffer(),
        active: this.active(),
      });
      this.schedules.reload();
      this.toast.ok(`Hours for ${this.locationName()} saved.`);
    } catch (err) {
      this.toast.error(err, 'Your hours could not be saved. Please try again.');
    } finally {
      this.saving.set(false);
    }
  }

  protected async addLeave(event: Event): Promise<void> {
    event.preventDefault();
    this.leaveError.set('');
    const from = this.leaveFrom;
    const to = this.leaveTo || from;
    if (!from) return this.leaveError.set('Choose the first day.');
    if (from < this.today) return this.leaveError.set('Time off must start today or later.');
    if (to < from) return this.leaveError.set('The last day must be on or after the first.');
    if (this.partDay && (!this.leaveStart || !this.leaveEnd || this.leaveStart >= this.leaveEnd))
      return this.leaveError.set('Choose a start time before the end time.');
    this.saving.set(true);
    try {
      const leave = {
        from,
        to,
        locationIds: this.leaveWhere ? [this.leaveWhere] : [],
        startTime: this.partDay ? this.leaveStart : null,
        endTime: this.partDay ? this.leaveEnd : null,
      };
      const id = await this.data.create(this.ws.path('leaves'), leave);
      // New bookings are blocked now; existing ones in this time need a decision (DOC-11).
      void findConflicts(this.bookings, { id, ...leave }).then(
        (hits) => hits.length && this.showConflicts({ id, ...leave }),
      );
      this.leaveFrom = this.leaveTo = this.leaveStart = this.leaveEnd = this.leaveWhere = '';
      this.partDay = false;
      this.leaves.reload();
      this.toast.ok('Time off added.');
    } catch (err) {
      this.toast.error(err, 'Time off could not be added. Please try again.');
    } finally {
      this.saving.set(false);
    }
  }

  protected showConflicts(l: Leave): void {
    this.dialog.open(LeaveConflictsDialog, {
      data: { leave: l, label: this.label(l) },
      injector: this.injector,
      width: '40rem',
      maxWidth: '96vw',
    });
  }

  protected async removeLeave(l: Leave): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Remove this time off?',
      message: `${this.label(l)}. Patients can book these times again.`,
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (!ok) return;
    try {
      await this.data.remove(this.ws.path(`leaves/${l.id}`));
      this.leaves.reload();
      this.toast.ok('Time off removed.');
    } catch (err) {
      this.toast.error(err);
    }
  }
}
