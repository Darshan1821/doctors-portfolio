import { Component, computed, effect, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ApiError } from '../../../core/api/worker-api';
import { BookingApi } from '../../../data/booking/booking-api';
import { to12h } from '../../../data/booking/booking-ui';
import { CONSULT_TYPES, ConsultType } from '../../../data/booking/types';
import { FirestoreData } from '../../../data/firestore-data';
import { Clinic } from '../../../data/models';
import { valueOf } from '../../../shared/resource-value';
import { todayIst } from '../../../shared/time/ist';
import { Toast } from '../../../shared/ui/toast';
import { DoctorWorkspace } from '../data/workspace';

export interface WalkInDialogData {
  date?: string;
  /** Book again for a patient the doctor already treats. */
  patientId?: string;
  patientName?: string;
  location?: string;
}

/**
 * DOC-17: a confirmed booking entered by the doctor for someone at the desk or on
 * the phone. New patients get a record they can claim later by signing up.
 */
@Component({
  selector: 'app-walk-in-dialog',
  imports: [
    FormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
  ],
  template: `
    <h2 mat-dialog-title>
      {{ d.patientId ? 'Book again for ' + d.patientName : 'Walk-in / phone booking' }}
    </h2>
    <mat-dialog-content>
      <form class="app-form-grid" (submit)="save($event)" id="walkin" novalidate>
        @if (!d.patientId) {
          <div class="two">
            <mat-form-field>
              <mat-label>Patient name</mat-label>
              <input matInput name="name" [(ngModel)]="name" maxlength="100" required />
            </mat-form-field>
            <mat-form-field>
              <mat-label>Mobile number</mat-label>
              <input matInput name="phone" type="tel" [(ngModel)]="phone" maxlength="20" required />
            </mat-form-field>
          </div>
          <mat-form-field>
            <mat-label>Email (optional, for reminders)</mat-label>
            <input matInput name="email" type="email" [(ngModel)]="email" maxlength="254" />
          </mat-form-field>
        }
        <div class="two">
          <mat-form-field>
            <mat-label>Location</mat-label>
            <mat-select name="loc" [ngModel]="location()" (ngModelChange)="pickLocation($event)">
              @for (p of places(); track p.id) {
                <mat-option [value]="p.id">{{ p.name }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Consultation</mat-label>
            <mat-select name="type" [(ngModel)]="type">
              @for (k of typeKeys; track k) {
                <mat-option [value]="k">{{ types[k] }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </div>
        <div class="three">
          <mat-form-field>
            <mat-label>Date</mat-label>
            <input
              matInput
              type="date"
              name="date"
              [min]="today"
              [ngModel]="date()"
              (ngModelChange)="pickDate($event)"
            />
          </mat-form-field>
          <mat-form-field>
            <mat-label>Time</mat-label>
            <input matInput type="time" step="300" name="start" [(ngModel)]="start" />
          </mat-form-field>
          <mat-form-field>
            <mat-label>Length</mat-label>
            <mat-select name="minutes" [(ngModel)]="minutes">
              @for (m of [10, 15, 20, 30, 45, 60, 90]; track m) {
                <mat-option [value]="m">{{ m }} min</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </div>
        @if (free().length) {
          <div class="grid gap-1">
            <span class="text-sm text-ink-soft">Free in your hours:</span>
            <div class="flex flex-wrap gap-1">
              @for (t of free(); track t) {
                <button matButton type="button" [class.on]="start === t" (click)="start = t">
                  {{ to12h(t) }}
                </button>
              }
            </div>
          </div>
        }
        <div class="two">
          <mat-form-field>
            <mat-label>Fee (₹)</mat-label>
            <input matInput type="number" name="fee" [(ngModel)]="fee" />
            <mat-hint>0 for no fee.</mat-hint>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Payment</mat-label>
            <mat-select name="payAt" [(ngModel)]="payAt">
              <mat-option value="clinic">At the clinic</mat-option>
              <mat-option value="upi">UPI (already paid or to pay)</mat-option>
            </mat-select>
          </mat-form-field>
        </div>
        <mat-form-field>
          <mat-label>Note (optional)</mat-label>
          <input matInput name="note" [(ngModel)]="note" maxlength="300" />
        </mat-form-field>
        @if (error()) {
          <p class="m-0 text-sm text-error" role="alert">{{ error() }}</p>
        }
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close>Cancel</button>
      <button matButton="filled" type="submit" form="walkin" [disabled]="busy()">
        {{ busy() ? 'Booking…' : 'Book and confirm' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .two,
    .three {
      display: grid;
      gap: 0 1rem;
    }
    @media (min-width: 600px) {
      .two {
        grid-template-columns: 1fr 1fr;
      }
      .three {
        grid-template-columns: repeat(3, 1fr);
      }
    }
    .on {
      background: color-mix(in srgb, var(--app-olive) 14%, transparent);
    }
  `,
})
export class WalkInDialog {
  protected readonly d = inject<WalkInDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<WalkInDialog, boolean>);
  private readonly api = inject(BookingApi);
  private readonly data = inject(FirestoreData);
  private readonly ws = inject(DoctorWorkspace);
  private readonly toast = inject(Toast);

  protected readonly today = todayIst();
  protected readonly types = CONSULT_TYPES;
  protected readonly typeKeys = Object.keys(CONSULT_TYPES) as ConsultType[];
  protected readonly to12h = to12h;

  protected name = '';
  protected phone = '';
  protected email = '';
  protected type: ConsultType = this.d.patientId ? 'follow-up' : 'new';
  protected start = '';
  protected minutes = 15;
  protected fee: number | null = null;
  protected payAt: 'clinic' | 'upi' = 'clinic';
  protected note = '';
  protected readonly location = signal(this.d.location ?? '');
  protected readonly date = signal(
    this.d.date && this.d.date >= this.today ? this.d.date : this.today,
  );
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  private readonly clinics = resource({ loader: () => this.data.cachedList<Clinic>('clinics') });
  protected readonly places = computed(() => {
    const p = valueOf(this.ws.profile);
    const names = new Map((valueOf(this.clinics) ?? []).map((c) => [c.id, c.name]));
    const list = (p?.clinicIds ?? []).map((id) => ({ id, name: names.get(id) ?? 'Clinic' }));
    if (p?.fees?.['online'] !== undefined) list.push({ id: 'online', name: 'Online consultation' });
    return list;
  });

  private readonly day = resource({
    params: () => {
      const [doctorId, location, date] = [this.ws.id(), this.location(), this.date()];
      return doctorId && location && date ? { doctorId, location, date } : undefined;
    },
    loader: ({ params }) => this.api.daySlots(params.doctorId, params.location, params.date),
  });
  protected readonly free = computed(() =>
    (valueOf(this.day)?.slots ?? []).filter((s) => s.available).map((s) => s.start),
  );

  constructor() {
    effect(() => {
      const places = this.places();
      if (!this.location() && places.length) this.pickLocation(places[0].id);
    });
  }

  protected pickLocation(id: string): void {
    this.location.set(id);
    this.fee = valueOf(this.ws.profile)?.fees?.[id] ?? 0;
  }
  protected pickDate(date: string): void {
    this.date.set(date);
    this.start = '';
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set('');
    if (
      !this.d.patientId &&
      (this.name.trim().length < 2 || !/^[+0-9 ()-]{7,20}$/.test(this.phone.trim()))
    )
      return this.error.set("Enter the patient's name and mobile number.");
    if (!this.location() || !this.date() || !/^\d{2}:\d{2}$/.test(this.start))
      return this.error.set('Choose the location, date and time.');
    const fee = Number(this.fee ?? 0);
    if (!Number.isInteger(fee) || fee < 0) return this.error.set('Enter the fee in whole rupees.');
    this.busy.set(true);
    try {
      await this.api.walkIn({
        doctorId: this.ws.id(),
        location: this.location(),
        date: this.date(),
        start: this.start,
        minutes: this.minutes,
        type: this.type,
        patientId: this.d.patientId,
        name: this.d.patientId ? undefined : this.name.trim(),
        phone: this.d.patientId ? undefined : this.phone.trim(),
        email: this.d.patientId ? undefined : this.email.trim() || undefined,
        amount: fee,
        payAt: this.payAt,
        note: this.note.trim() || undefined,
      });
      this.toast.ok('Booked and confirmed.');
      this.ref.close(true);
    } catch (err) {
      this.error.set(err instanceof ApiError ? err.message : 'Booking failed. Please try again.');
    } finally {
      this.busy.set(false);
    }
  }
}
