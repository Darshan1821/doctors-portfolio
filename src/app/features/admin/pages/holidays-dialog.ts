import { Component, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { LucideTrash2 } from '@lucide/angular';
import { AdminData } from '../../../data/admin-data';
import { ID } from '../../../data/firestore-data';
import { Clinic, ClinicHoliday } from '../../../data/models';
import { Skeleton } from '../../../shared/ui/skeleton';
import { Toast } from '../../../shared/ui/toast';

export interface HolidaysDialogData {
  clinic: Clinic;
  all: Clinic[];
}

const todayIst = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const pretty = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

/**
 * Clinic-wide closures (festivals, maintenance). No doctor can be booked at this
 * clinic on these dates; doctors' own time off is separate.
 */
@Component({
  selector: 'app-holidays-dialog',
  imports: [
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    Skeleton,
    LucideTrash2,
  ],
  template: `
    <h2 mat-dialog-title>Holidays · {{ d.clinic.name }}</h2>
    <mat-dialog-content>
      <form class="add" (submit)="add($event)" novalidate>
        <div class="app-form-grid">
          <div class="two">
            <mat-form-field>
              <mat-label>Date</mat-label>
              <input matInput type="date" name="date" [(ngModel)]="date" [min]="today" />
            </mat-form-field>
            <mat-form-field>
              <mat-label>Name</mat-label>
              <input matInput name="name" [(ngModel)]="name" placeholder="Diwali" maxlength="80" />
            </mat-form-field>
          </div>
          @if (d.all.length > 1) {
            <mat-checkbox name="every" [(ngModel)]="everyClinic"
              >Close all {{ d.all.length }} clinics that day</mat-checkbox
            >
          }
        </div>
        @if (error()) {
          <p class="m-0 text-sm text-error" role="alert">{{ error() }}</p>
        }
        <button matButton="filled" type="submit" class="justify-self-start" [disabled]="busy()">
          Add holiday
        </button>
      </form>

      <h3 class="mb-2 mt-6 text-lg">Upcoming</h3>
      @if (holidays.isLoading() && !holidays.hasValue()) {
        <app-skeleton label="Loading holidays" [rows]="3" />
      } @else if (!holidays.value()?.length) {
        <p class="m-0 text-ink-soft">No holidays planned.</p>
      } @else {
        <ul class="list">
          @for (h of holidays.value(); track h.id) {
            <li>
              <span
                ><strong>{{ pretty(h.id) }}</strong> · {{ h.name }}</span
              >
              <button
                matIconButton
                type="button"
                (click)="remove(h)"
                [disabled]="busy()"
                [attr.aria-label]="'Remove ' + h.name + ' on ' + pretty(h.id)"
              >
                <svg lucideTrash2 [size]="18" aria-hidden="true"></svg>
              </button>
            </li>
          }
        </ul>
      }
      <p class="mt-4 text-sm text-ink-soft">
        Existing bookings on a new holiday are not moved automatically; ask the doctors to
        reschedule them.
      </p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close>Done</button>
    </mat-dialog-actions>
  `,
  styles: `
    .add {
      display: grid;
      gap: 0.75rem;
    }
    .two {
      display: grid;
      gap: 0 1rem;
    }
    @media (min-width: 560px) {
      .two {
        grid-template-columns: 1fr 1fr;
      }
    }
    .list {
      display: grid;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .list li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      min-height: 52px;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
  `,
})
export class HolidaysDialog {
  protected readonly d = inject<HolidaysDialogData>(MAT_DIALOG_DATA);
  private readonly data = inject(AdminData);
  private readonly toast = inject(Toast);

  protected readonly today = todayIst();
  protected readonly pretty = pretty;
  protected date = '';
  protected name = '';
  protected everyClinic = false;
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected readonly holidays = resource({
    loader: async () =>
      (
        await this.data.cachedList<ClinicHoliday>(`clinics/${this.d.clinic.id}/holidays`, {
          where: [[ID, '>=', this.today]],
        })
      ).sort((a, b) => a.id.localeCompare(b.id)),
  });

  protected async add(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set('');
    const name = this.name.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(this.date)) return this.error.set('Choose a date.');
    if (this.date < this.today) return this.error.set('Choose today or a later date.');
    if (name.length < 2) return this.error.set('Give the holiday a name.');
    const clinics = this.everyClinic ? this.d.all : [this.d.clinic];
    this.busy.set(true);
    try {
      await Promise.all(
        clinics.map((c) => this.data.set(`clinics/${c.id}/holidays/${this.date}`, { name })),
      );
      this.toast.ok(clinics.length > 1 ? `${name} added for all clinics.` : `${name} added.`);
      this.date = this.name = '';
      this.everyClinic = false;
      this.holidays.reload();
    } catch (err) {
      this.toast.error(err);
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(h: ClinicHoliday): Promise<void> {
    this.busy.set(true);
    try {
      await this.data.remove(`clinics/${this.d.clinic.id}/holidays/${h.id}`);
      this.toast.ok(`${h.name} removed.`);
      this.holidays.reload();
    } catch (err) {
      this.toast.error(err);
    } finally {
      this.busy.set(false);
    }
  }
}
