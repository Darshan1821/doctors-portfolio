import { Component, Injector, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { ApiError } from '../../../core/api/worker-api';
import { BookingApi } from '../../../data/booking/booking-api';
import { slotLabel } from '../../../data/booking/booking-ui';
import { toMinutes } from '../../../data/booking/slots';
import { ACTIVE_STATUSES, Appointment } from '../../../data/booking/types';
import { dayRange } from '../../../shared/time/ist';
import { StatusChip } from '../../../shared/ui/status-chip';
import { Toast } from '../../../shared/ui/toast';
import { DoctorBookings } from '../data/bookings';
import { Leave } from '../data/doctor-models';
import { DoctorAppointmentDialog } from './appointment-dialog';

/** Bookings still active inside a time-off period (its days, places and hours). */
export async function findConflicts(bookings: DoctorBookings, l: Leave): Promise<Appointment[]> {
  const days = Math.min(
    62,
    Math.round((Date.parse(`${l.to}T00:00:00Z`) - Date.parse(`${l.from}T00:00:00Z`)) / 86_400_000) +
      1,
  );
  const rows = await bookings.onDays(dayRange(l.from, Math.max(1, days)));
  return rows.filter((a) => {
    if (!ACTIVE_STATUSES.includes(a.status) || a.status === 'CHECKED_IN') return false;
    if (l.locationIds?.length && !l.locationIds.includes(a.location)) return false;
    if (!l.startTime || !l.endTime) return true;
    return toMinutes(a.start) < toMinutes(l.endTime) && toMinutes(l.startTime) < toMinutes(a.end);
  });
}

export interface LeaveConflictsData {
  leave: Leave;
  label: string;
}

/** DOC-11: bookings that fall in time off; move them one by one or cancel them all with notice. */
@Component({
  selector: 'app-leave-conflicts-dialog',
  imports: [
    FormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    StatusChip,
  ],
  template: `
    <h2 mat-dialog-title>Bookings during your time off</h2>
    <mat-dialog-content>
      <div class="grid gap-4 pt-1">
        <p class="m-0 text-ink-soft">{{ d.label }}</p>
        @if (list.isLoading()) {
          <p class="m-0">Checking your bookings…</p>
        } @else if (!list.value()?.length) {
          <p class="m-0">No bookings fall in this time off.</p>
        } @else {
          <ul class="rows">
            @for (a of list.value(); track a.id) {
              <li>
                <span class="grid min-w-0 flex-1">
                  <span class="font-semibold">{{ a.patientName }}</span>
                  <span class="text-sm text-ink-soft">{{ slot(a) }} · {{ a.locationName }}</span>
                </span>
                <app-status-chip [status]="a.status" />
                <button matButton type="button" (click)="open(a)">Move…</button>
              </li>
            }
          </ul>
          <mat-form-field subscriptSizing="dynamic">
            <mat-label>Message to these patients</mat-label>
            <textarea matInput rows="2" maxlength="300" [(ngModel)]="reason"></textarea>
            <mat-hint>Sent with the cancellation. Paid bookings are marked for refund.</mat-hint>
          </mat-form-field>
          @if (error()) {
            <p class="m-0 text-sm text-error" role="alert">{{ error() }}</p>
          }
        }
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" [mat-dialog-close]="changed">Close</button>
      @if (list.value()?.length) {
        <button
          matButton="filled"
          type="button"
          class="danger"
          (click)="cancelAll()"
          [disabled]="busy()"
        >
          {{
            busy()
              ? 'Cancelling ' + done() + '/' + list.value()!.length + '…'
              : 'Cancel all ' + list.value()!.length
          }}
        </button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    .rows {
      display: grid;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .rows li {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.5rem 0;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    .danger {
      --mat-button-filled-container-color: var(--mat-sys-error);
      --mat-button-filled-label-text-color: var(--mat-sys-on-error);
    }
  `,
})
export class LeaveConflictsDialog {
  protected readonly d = inject<LeaveConflictsData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<LeaveConflictsDialog, boolean>);
  private readonly bookings = inject(DoctorBookings);
  private readonly api = inject(BookingApi);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly toast = inject(Toast);

  protected readonly slot = slotLabel;
  protected reason =
    'The doctor is unavailable at this time. Please book another time; we are sorry for the trouble.';
  protected readonly busy = signal(false);
  protected readonly done = signal(0);
  protected readonly error = signal('');
  protected changed = false;

  protected readonly list = resource({ loader: () => findConflicts(this.bookings, this.d.leave) });

  protected open(a: Appointment): void {
    this.dialog
      .open(DoctorAppointmentDialog, {
        data: a,
        injector: this.injector,
        width: '36rem',
        maxWidth: '96vw',
      })
      .afterClosed()
      .subscribe((changed) => {
        if (!changed) return;
        this.changed = true;
        this.list.reload();
      });
  }

  protected async cancelAll(): Promise<void> {
    const reason = this.reason.trim();
    if (reason.length < 3) return this.error.set('Write a short message for the patients.');
    this.busy.set(true);
    this.done.set(0);
    this.error.set('');
    const failed: string[] = [];
    for (const a of this.list.value() ?? []) {
      try {
        await this.api.cancel(a.id, reason);
      } catch (err) {
        failed.push(`${a.patientName}: ${err instanceof ApiError ? err.message : 'failed'}`);
      }
      this.done.update((n) => n + 1);
    }
    this.busy.set(false);
    this.changed = true;
    if (failed.length) {
      this.error.set(`Some could not be cancelled. ${failed.join(' ')}`);
      this.list.reload();
      return;
    }
    this.toast.ok('All cancelled. Patients have been told.');
    this.ref.close(true);
  }
}
