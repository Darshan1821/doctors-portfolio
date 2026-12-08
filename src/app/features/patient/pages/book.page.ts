import { Component, computed, effect, inject, resource, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideMapPin, LucideVideo } from '@lucide/angular';
import { map } from 'rxjs';
import { ApiError } from '../../../core/api/worker-api';
import { BookingApi } from '../../../data/booking/booking-api';
import { dayLabel, to12h } from '../../../data/booking/booking-ui';
import { CONSULT_TYPES, ConsultType } from '../../../data/booking/types';
import { FirestoreData } from '../../../data/firestore-data';
import {
  Clinic,
  DoctorProfile,
  LegacyDoctorDoc,
  doctorDisplayName,
  toDoctorProfile,
} from '../../../data/models';
import { valueOf } from '../../../shared/resource-value';
import { todayIst } from '../../../shared/time/ist';
import { DateStrip } from '../../../shared/ui/date-strip';
import { EmptyState } from '../../../shared/ui/empty-state';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Skeleton } from '../../../shared/ui/skeleton';
import { TimeSlotPicker } from '../../../shared/ui/time-slot-picker';
import { PatientStore } from '../data/patient-store';

interface Place {
  id: string;
  name: string;
  detail: string;
  fee: number;
  online: boolean;
}

/** PAT-11, PAT-12, PAT-14: doctor → place → day → time → details → hold. */
@Component({
  selector: 'app-patient-book',
  imports: [
    PortalPage,
    RouterLink,
    FormsModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    DateStrip,
    TimeSlotPicker,
    Skeleton,
    EmptyState,
    LucideMapPin,
    LucideVideo,
  ],
  template: `
    <app-portal-page title="Book an appointment">
      @if (doctors.isLoading() && !doctors.hasValue()) {
        <app-skeleton label="Loading doctors" [rows]="3" />
      } @else if (doctors.error()) {
        <app-empty-state framed tone="error" title="Doctors could not be loaded">
          <button matButton="outlined" type="button" (click)="doctors.reload()">Retry</button>
        </app-empty-state>
      } @else if (!bookable().length) {
        <app-empty-state
          framed
          title="Online booking is not open yet"
          message="Please call the clinic to book for now."
        />
      } @else {
        <section class="step" aria-labelledby="s-doc">
          <h2 id="s-doc" class="step-title"><span class="num">1</span>Doctor</h2>
          <div class="cards" role="radiogroup" aria-labelledby="s-doc">
            @for (d of bookable(); track d.id) {
              <button
                type="button"
                class="card"
                role="radio"
                [attr.aria-checked]="d.id === doctorId()"
                [class.on]="d.id === doctorId()"
                (click)="pickDoctor(d.id)"
              >
                @if (d.photoUrl) {
                  <img [src]="d.photoUrl" alt="" width="48" height="48" class="avatar" />
                } @else {
                  <span class="avatar initial" aria-hidden="true">{{ d.firstName[0] }}</span>
                }
                <span class="grid text-left">
                  <span class="font-semibold">{{ name(d) }}</span>
                  <span class="text-sm text-ink-soft">{{
                    d.designation ?? 'Ayurveda physician'
                  }}</span>
                </span>
              </button>
            }
          </div>
        </section>

        @if (doctor(); as d) {
          <section class="step" aria-labelledby="s-place">
            <h2 id="s-place" class="step-title"><span class="num">2</span>Where</h2>
            @if (!places().length) {
              <p class="m-0 text-ink-soft">{{ name(d) }} has not opened bookings yet.</p>
            }
            <div class="cards" role="radiogroup" aria-labelledby="s-place">
              @for (p of places(); track p.id) {
                <button
                  type="button"
                  class="card"
                  role="radio"
                  [attr.aria-checked]="p.id === location()"
                  [class.on]="p.id === location()"
                  (click)="pickPlace(p.id)"
                >
                  @if (p.online) {
                    <svg lucideVideo [size]="20" aria-hidden="true"></svg>
                  } @else {
                    <svg lucideMapPin [size]="20" aria-hidden="true"></svg>
                  }
                  <span class="grid flex-1 text-left">
                    <span class="font-semibold">{{ p.name }}</span>
                    <span class="text-sm text-ink-soft">{{ p.detail }}</span>
                  </span>
                  <span class="fee">{{ p.fee ? '₹' + p.fee : 'Free' }}</span>
                </button>
              }
            </div>
          </section>
        }

        @if (location()) {
          <section class="step" aria-labelledby="s-when">
            <h2 id="s-when" class="step-title"><span class="num">3</span>When</h2>
            <app-date-strip
              [start]="today"
              [count]="horizon()"
              label="Choose a day"
              [(selected)]="date"
            />
            @if (day.isLoading()) {
              <app-skeleton label="Loading times" [rows]="2" />
            } @else if (day.error()) {
              <app-empty-state framed tone="error" title="Times could not be loaded">
                <button matButton="outlined" type="button" (click)="day.reload()">Retry</button>
              </app-empty-state>
            } @else if (date()) {
              <app-time-slot-picker [slots]="slotChips()" [(selected)]="start" />
            }
          </section>
        }

        @if (start() && terms(); as t) {
          <section class="step" aria-labelledby="s-details">
            <h2 id="s-details" class="step-title"><span class="num">4</span>Details</h2>
            <div class="app-form-grid">
              @if (family().length) {
                <mat-form-field>
                  <mat-label>Who is this appointment for?</mat-label>
                  <mat-select [value]="forId()" (selectionChange)="forId.set($event.value)">
                    <mat-option value="">Me ({{ myName() }})</mat-option>
                    @for (p of family(); track p.id) {
                      <mat-option [value]="p.id">{{ p.name }} ({{ p.relation }})</mat-option>
                    }
                  </mat-select>
                  <mat-hint>
                    <a routerLink="/patient/profile" fragment="family">Add a family member</a>
                  </mat-hint>
                </mat-form-field>
              }
              <mat-form-field>
                <mat-label>Consultation</mat-label>
                <mat-select [(ngModel)]="type" name="type">
                  @for (k of typeKeys; track k) {
                    <mat-option [value]="k">{{ types[k] }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field>
                <mat-label>Reason for visit (optional)</mat-label>
                <textarea
                  matInput
                  rows="3"
                  maxlength="300"
                  [(ngModel)]="note"
                  name="note"
                  placeholder="e.g. acidity for 3 months"
                ></textarea>
                <mat-hint align="end">{{ note.length }}/300</mat-hint>
              </mat-form-field>
              @if (note.trim()) {
                <div class="two">
                  <mat-form-field>
                    <mat-label>How long has this been going on?</mat-label>
                    <input
                      matInput
                      name="duration"
                      maxlength="100"
                      [(ngModel)]="duration"
                      placeholder="e.g. 3 months"
                    />
                  </mat-form-field>
                  <mat-form-field>
                    <mat-label>Treatment tried so far (optional)</mat-label>
                    <input
                      matInput
                      name="prior"
                      maxlength="500"
                      [(ngModel)]="prior"
                      placeholder="e.g. antacids, home remedies"
                    />
                  </mat-form-field>
                </div>
              }
            </div>
            @if (t.fee && t.upi && t.payAtClinic) {
              <div class="grid gap-2">
                <span class="text-sm font-semibold" id="pay-label">How will you pay?</span>
                <mat-button-toggle-group
                  [value]="payAt()"
                  (change)="payAt.set($event.value)"
                  aria-labelledby="pay-label"
                  hideSingleSelectionIndicator
                >
                  <mat-button-toggle value="upi">UPI now</mat-button-toggle>
                  <mat-button-toggle value="clinic">{{
                    location() === 'online' ? 'After the consultation' : 'At the clinic'
                  }}</mat-button-toggle>
                </mat-button-toggle-group>
              </div>
            }
            <div class="summary" aria-live="polite">
              <p class="m-0">
                <strong>{{ name(doctor()!) }}</strong> · {{ place()?.name }}
              </p>
              <p class="m-0">{{ dayLabel(date()!) }}, {{ to12h(start()!) }}</p>
              <p class="m-0 text-sm text-ink-soft">{{ payNote() }}</p>
            </div>
            @if (error()) {
              <p class="m-0 text-sm text-error" role="alert">{{ error() }}</p>
            }
            <div class="flex justify-end">
              <button matButton="filled" type="button" (click)="book()" [disabled]="busy()">
                {{ busy() ? 'Booking…' : bookLabel() }}
              </button>
            </div>
          </section>
        }
      }
    </app-portal-page>
  `,
  styles: `
    .two {
      display: grid;
      gap: 0 1rem;
    }
    @media (min-width: 600px) {
      .two {
        grid-template-columns: 1fr 1fr;
      }
    }
    .step {
      display: grid;
      gap: 1rem;
      padding: 1.5rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
      min-width: 0;
    }
    .step-title {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin: 0;
      font-size: 1.375rem;
    }
    .num {
      display: inline-grid;
      place-items: center;
      width: 1.75rem;
      height: 1.75rem;
      border-radius: 999px;
      background: var(--app-olive);
      color: #fff;
      font-family: var(--app-font-body, inherit);
      font-size: 0.875rem;
      font-weight: 700;
    }
    .cards {
      display: grid;
      gap: 0.75rem;
      grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
    }
    .card {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-height: 64px;
      padding: 0.75rem 1rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-md);
      background: #fff;
      color: var(--app-ink);
      font: inherit;
      cursor: pointer;
      text-align: left;
    }
    .card:hover {
      border-color: var(--app-olive);
    }
    .card:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 2px;
    }
    .card.on {
      border-color: var(--app-olive);
      box-shadow: inset 0 0 0 1px var(--app-olive);
      background: color-mix(in srgb, var(--app-olive) 6%, #fff);
    }
    .card > svg {
      flex-shrink: 0;
      color: var(--app-olive);
    }
    .avatar {
      flex-shrink: 0;
      width: 48px;
      height: 48px;
      border-radius: 999px;
      object-fit: cover;
    }
    .initial {
      display: grid;
      place-items: center;
      background: var(--app-sand-light);
      color: var(--app-olive-dark);
      font-weight: 700;
    }
    .fee {
      font-weight: 700;
      color: var(--app-olive-dark);
    }
    .summary {
      display: grid;
      gap: 0.25rem;
      padding: 1rem;
      border-radius: var(--app-radius-md);
      background: var(--app-sand-light);
    }
  `,
})
export class PatientBookPage {
  private readonly data = inject(FirestoreData);
  private readonly api = inject(BookingApi);
  private readonly store = inject(PatientStore);
  private readonly router = inject(Router);
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap.pipe(map((p) => p)));

  protected readonly today = todayIst();
  protected readonly types = CONSULT_TYPES;
  protected readonly typeKeys = Object.keys(CONSULT_TYPES) as ConsultType[];
  protected readonly dayLabel = (d: string) => dayLabel(d, { weekday: 'long', month: 'long' });
  protected readonly to12h = to12h;
  protected readonly name = doctorDisplayName;

  protected readonly doctorId = signal<string | null>(null);
  protected readonly location = signal<string | null>(null);
  protected readonly date = signal<string | null>(null);
  protected readonly start = signal<string | null>(null);
  protected readonly payAt = signal<'upi' | 'clinic'>('upi');
  protected type: ConsultType = 'new';
  protected note = '';
  protected duration = '';
  protected prior = '';
  /** PAT-2: '' for the account holder, else a family member's record id (`?for=`). */
  protected readonly forId = signal('');
  protected readonly family = computed(() => valueOf(this.store.family) ?? []);
  protected readonly myName = computed(() => valueOf(this.store.profile)?.name ?? 'you');
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected readonly doctors = resource({
    loader: async () => {
      const [docs, clinics] = await Promise.all([
        this.data.cachedList<LegacyDoctorDoc & Partial<DoctorProfile>>('doctors', {
          where: [['status', '==', true]],
        }),
        this.data.cachedList<Clinic>('clinics'),
      ]);
      return { doctors: docs.map(toDoctorProfile), clinics };
    },
  });
  /** Doctors who can take online bookings: published and with a sign-in account. */
  protected readonly bookable = computed(() =>
    (valueOf(this.doctors)?.doctors ?? []).filter((d) => d.uid && d.published !== false),
  );
  protected readonly doctor = computed(() => this.bookable().find((d) => d.id === this.doctorId()));
  protected readonly places = computed<Place[]>(() => {
    const d = this.doctor();
    if (!d) return [];
    const clinics = new Map((valueOf(this.doctors)?.clinics ?? []).map((c) => [c.id, c]));
    const out: Place[] = d.clinicIds
      .map((id) => clinics.get(id))
      .filter((c): c is Clinic => !!c && c.status)
      .map((c) => ({
        id: c.id,
        name: c.name,
        detail: c.location?.address ?? '',
        fee: d.fees?.[c.id] ?? 0,
        online: false,
      }));
    if (d.fees?.['online'] !== undefined)
      out.push({
        id: 'online',
        name: 'Online consultation',
        detail: 'Video call from home',
        fee: d.fees['online'],
        online: true,
      });
    return out;
  });
  protected readonly place = computed(() => this.places().find((p) => p.id === this.location()));

  protected readonly day = resource({
    params: () => {
      const [doctorId, location, date] = [this.doctorId(), this.location(), this.date()];
      return doctorId && location && date ? { doctorId, location, date } : undefined;
    },
    loader: ({ params }) => this.api.daySlots(params.doctorId, params.location, params.date),
  });
  protected readonly terms = computed(() => valueOf(this.day)?.terms);
  protected readonly horizon = signal(14);
  protected readonly slotChips = computed(() =>
    (valueOf(this.day)?.slots ?? []).map((s) => ({ start: s.start, available: s.available })),
  );

  protected readonly payNote = computed(() => {
    const t = this.terms();
    if (!t || !t.fee) return 'No fee.';
    if (this.payAt() === 'clinic' && t.payAtClinic) return `₹${t.fee}, paid at your visit.`;
    if (t.upi)
      return `₹${t.fee} by UPI. We hold this time for ${t.paymentWindowMinutes} minutes while you pay.`;
    return `₹${t.fee}, paid at your visit.`;
  });
  protected readonly bookLabel = computed(() => {
    const t = this.terms();
    return t?.fee && t.upi && !(this.payAt() === 'clinic' && t.payAtClinic)
      ? 'Hold this time and pay'
      : 'Request appointment';
  });

  constructor() {
    // Deep links from the website: /patient/book?doctor=<id>[&location=<id>]
    effect(() => {
      const q = this.query();
      const list = this.bookable();
      if (!q || !list.length || this.doctorId()) return;
      const wanted = q.get('doctor');
      if (wanted && list.some((d) => d.id === wanted)) {
        this.doctorId.set(wanted);
        const loc = q.get('location');
        if (loc) this.location.set(loc);
      } else if (list.length === 1) this.doctorId.set(list[0].id);
    });
    // From a family member's "Book" button: /patient/book?for=<record id>
    effect(() => {
      const id = this.query()?.get('for');
      if (id && this.family().some((p) => p.id === id)) this.forId.set(id);
    });
    // One place only: pick it.
    effect(() => {
      const p = this.places();
      if (p.length === 1 && !this.location()) this.location.set(p[0].id);
    });
    effect(() => {
      const t = this.terms();
      if (t) this.horizon.set(Math.max(1, Math.min(60, t.bookingHorizonDays + 1)));
      if (t && !t.upi) this.payAt.set('clinic');
    });
  }

  protected pickDoctor(id: string): void {
    if (id === this.doctorId()) return;
    this.doctorId.set(id);
    this.location.set(null);
    this.date.set(null);
    this.start.set(null);
  }

  protected pickPlace(id: string): void {
    this.location.set(id);
    this.start.set(null);
    this.date.set(this.date() ?? this.today);
  }

  protected async book(): Promise<void> {
    const [doctorId, location, date, start] = [
      this.doctorId(),
      this.location(),
      this.date(),
      this.start(),
    ];
    if (!doctorId || !location || !date || !start) return;
    this.error.set('');
    if (!this.store.hasProfile()) {
      const next = this.router.url;
      await this.router.navigate(['/patient/profile'], { queryParams: { next } });
      return;
    }
    this.busy.set(true);
    try {
      const res = await this.api.hold({
        doctorId,
        location,
        date,
        start,
        type: this.type,
        note: this.note.trim() || undefined,
        duration: (this.note.trim() && this.duration.trim()) || undefined,
        priorTreatment: (this.note.trim() && this.prior.trim()) || undefined,
        patientId: this.forId() || undefined,
        payAt: this.payAt(),
      });
      this.store.appointments.reload();
      await this.router.navigate(['/patient/appointments', res.id]);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'slot_taken') {
        this.start.set(null);
        this.day.reload();
      }
      if (err instanceof ApiError && err.code === 'profile_required') {
        await this.router.navigate(['/patient/profile'], {
          queryParams: { next: this.router.url },
        });
        return;
      }
      this.error.set(err instanceof ApiError ? err.message : 'Booking failed. Please try again.');
    } finally {
      this.busy.set(false);
    }
  }
}
