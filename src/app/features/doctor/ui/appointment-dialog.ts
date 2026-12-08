import { Component, computed, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { LucideImage, LucideMessageCircle, LucidePhone, LucideVideo } from '@lucide/angular';
import { ApiError, WorkerApi } from '../../../core/api/worker-api';
import { BookingApi } from '../../../data/booking/booking-api';
import { slotLabel, to12h } from '../../../data/booking/booking-ui';
import { Appointment, CONSULT_TYPES } from '../../../data/booking/types';
import { telUrl, whatsappUrl } from '../../../data/site-content';
import { valueOf } from '../../../shared/resource-value';
import { todayIst } from '../../../shared/time/ist';
import { Confirm } from '../../../shared/ui/confirm-dialog';
import { StatusChip } from '../../../shared/ui/status-chip';
import { Toast } from '../../../shared/ui/toast';
import { DoctorPrescriptions } from '../data/prescriptions';

type Mode = 'view' | 'reject' | 'decline' | 'cancel' | 'move' | 'refund' | 'meeting';

/** DOC-12 to DOC-16: one appointment with the actions its status allows. Closes with `true` on change. */
@Component({
  selector: 'app-doctor-appointment-dialog',
  imports: [
    FormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    RouterLink,
    StatusChip,
    LucidePhone,
    LucideMessageCircle,
    LucideImage,
    LucideVideo,
  ],
  template: `
    <h2 mat-dialog-title class="flex items-center justify-between gap-3">
      <span>{{ a.patientName }}</span>
      <app-status-chip [status]="a.status" />
    </h2>
    <mat-dialog-content>
      <div class="grid gap-4 pt-1">
        <dl class="facts">
          <dt>When</dt>
          <dd>{{ slot(a) }}</dd>
          <dt>Where</dt>
          <dd>{{ a.locationName }}</dd>
          @if (a.location === 'online' && a.meetingLink) {
            <dt>Video</dt>
            <dd>
              <a class="link" [href]="a.meetingLink" target="_blank" rel="noopener">{{
                a.meetingLink
              }}</a>
            </dd>
          }
          <dt>Type</dt>
          <dd>{{ types[a.type] }}{{ a.source === 'walk-in' ? ' · walk-in / phone' : '' }}</dd>
          @if (a.note) {
            <dt>Reason</dt>
            <dd class="whitespace-pre-line">{{ a.note }}</dd>
          }
          @if (a.intake?.duration) {
            <dt>For how long</dt>
            <dd>{{ a.intake!.duration }}</dd>
          }
          @if (a.intake?.priorTreatment) {
            <dt>Tried so far</dt>
            <dd class="whitespace-pre-line">{{ a.intake!.priorTreatment }}</dd>
          }
          <dt>Payment</dt>
          <dd>
            {{ a.payment.amount ? '₹' + a.payment.amount : 'Free' }} ·
            {{ payLabel() }}
            @if (a.payment.utr) {
              <br /><span class="mono">UTR {{ a.payment.utr }}</span> · note
              <span class="mono">{{ a.payment.ref }}</span>
            }
          </dd>
          @if (a.refund; as r) {
            <dt>Refund</dt>
            <dd>
              ₹{{ r.amount }} · {{ r.status === 'refunded' ? 'sent (' + r.ref + ')' : 'due' }}
            </dd>
          }
          @if (a.reschedule; as r) {
            <dt>Asks to move to</dt>
            <dd class="font-semibold">{{ slot(r) }}</dd>
          }
        </dl>

        <div class="flex flex-wrap gap-2">
          @if (a.patientPhone) {
            <a matButton="outlined" [href]="tel(a.patientPhone)">
              <svg lucidePhone matButtonIcon [size]="16" aria-hidden="true"></svg>Call
            </a>
            <a matButton="outlined" [href]="wa(a.patientPhone)" target="_blank" rel="noopener">
              <svg lucideMessageCircle matButtonIcon [size]="16" aria-hidden="true"></svg>WhatsApp
            </a>
          }
          @if (a.location === 'online' && a.meetingLink && canMeet()) {
            <a matButton="outlined" [href]="a.meetingLink" target="_blank" rel="noopener">
              <svg lucideVideo matButtonIcon [size]="16" aria-hidden="true"></svg>Join video
            </a>
          }
          @if (canMeet()) {
            <button matButton type="button" (click)="startMeeting()">
              {{ a.meetingLink ? 'Change video link' : 'Add video link' }}
            </button>
          }
          @if (a.payment.screenshotFileId) {
            <button matButton="outlined" type="button" (click)="openProof()">
              <svg lucideImage matButtonIcon [size]="16" aria-hidden="true"></svg>Payment screenshot
            </button>
          }
        </div>

        @switch (mode()) {
          @case ('reject') {
            <mat-form-field subscriptSizing="dynamic">
              <mat-label>Reason (sent to the patient)</mat-label>
              <textarea matInput rows="2" maxlength="300" [(ngModel)]="reason"></textarea>
            </mat-form-field>
          }
          @case ('cancel') {
            <mat-form-field subscriptSizing="dynamic">
              <mat-label>Reason (sent to the patient)</mat-label>
              <textarea matInput rows="2" maxlength="300" [(ngModel)]="reason"></textarea>
            </mat-form-field>
          }
          @case ('decline') {
            <mat-form-field subscriptSizing="dynamic">
              <mat-label>Note to the patient (optional)</mat-label>
              <textarea matInput rows="2" maxlength="300" [(ngModel)]="reason"></textarea>
            </mat-form-field>
          }
          @case ('refund') {
            <div class="grid gap-2 sm:grid-cols-2">
              <mat-form-field subscriptSizing="dynamic">
                <mat-label>Refund UPI reference</mat-label>
                <input matInput maxlength="60" [(ngModel)]="refundRef" />
              </mat-form-field>
              <mat-form-field subscriptSizing="dynamic">
                <mat-label>Note (optional)</mat-label>
                <input matInput maxlength="300" [(ngModel)]="reason" />
              </mat-form-field>
            </div>
          }
          @case ('meeting') {
            <mat-form-field subscriptSizing="dynamic">
              <mat-label>Your meeting link</mat-label>
              <input
                matInput
                type="url"
                inputmode="url"
                maxlength="500"
                placeholder="https://"
                [(ngModel)]="meetingLink"
              />
              <mat-hint>Paste your own room (Meet, Zoom…), or leave empty for a new link.</mat-hint>
            </mat-form-field>
          }
          @case ('move') {
            <div class="grid gap-2 sm:grid-cols-2">
              <mat-form-field subscriptSizing="dynamic">
                <mat-label>New date</mat-label>
                <input
                  matInput
                  type="date"
                  [min]="today"
                  [ngModel]="moveDate"
                  (ngModelChange)="pickMoveDate($event)"
                />
              </mat-form-field>
              <mat-form-field subscriptSizing="dynamic">
                <mat-label>New time</mat-label>
                <input matInput type="time" step="300" [(ngModel)]="moveStart" />
              </mat-form-field>
            </div>
            @if (freeTimes().length) {
              <div class="grid gap-1">
                <span class="text-sm text-ink-soft">Free in your hours that day:</span>
                <div class="flex flex-wrap gap-1">
                  @for (t of freeTimes(); track t) {
                    <button
                      matButton
                      type="button"
                      class="chip"
                      [class.on]="moveStart === t"
                      (click)="moveStart = t"
                    >
                      {{ to12h(t) }}
                    </button>
                  }
                </div>
              </div>
            }
          }
        }
        @if (error()) {
          <p class="m-0 text-sm text-error" role="alert">{{ error() }}</p>
        }
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end" class="flex-wrap gap-y-2">
      @if (mode() === 'view') {
        <button matButton type="button" mat-dialog-close>Close</button>
        @if (linked()) {
          <a matButton [routerLink]="['/doctor/patients', a.patientId]" mat-dialog-close>
            Patient chart
          </a>
        }
        @if (canWriteRx()) {
          <button matButton="outlined" type="button" (click)="writeRx()" [disabled]="busy()">
            Write prescription
          </button>
        }
        @if (
          a.patientId &&
          (a.status === 'COMPLETED' || a.status === 'NO_SHOW' || a.status === 'CHECKED_IN')
        ) {
          <button matButton="outlined" type="button" (click)="again()">Book follow-up</button>
        }
        @if (can('refund')) {
          <button matButton="outlined" type="button" (click)="mode.set('refund')">
            Mark refunded
          </button>
        }
        @if (can('move')) {
          <button matButton="outlined" type="button" (click)="startMove()">Reschedule</button>
        }
        @if (can('cancel')) {
          <button matButton type="button" class="danger" (click)="mode.set('cancel')">
            Cancel
          </button>
        }
        @if (can('visit')) {
          <button matButton="outlined" type="button" (click)="visit('NO_SHOW')" [disabled]="busy()">
            No-show
          </button>
          @if (a.status !== 'CHECKED_IN') {
            <button
              matButton="outlined"
              type="button"
              (click)="visit('CHECKED_IN')"
              [disabled]="busy()"
            >
              Check in
            </button>
          }
          <button matButton="filled" type="button" (click)="visit('COMPLETED')" [disabled]="busy()">
            Completed
          </button>
        }
        @if (can('decide')) {
          <button matButton type="button" class="danger" (click)="mode.set('reject')">
            Reject
          </button>
          <button matButton="filled" type="button" (click)="confirmIt()" [disabled]="busy()">
            {{ a.payment.utr ? 'Payment received: confirm' : 'Confirm' }}
          </button>
        }
        @if (can('reschedule-request')) {
          <button matButton type="button" (click)="mode.set('decline')">Keep original</button>
          <button matButton="filled" type="button" (click)="decide(true)" [disabled]="busy()">
            Approve new time
          </button>
        }
      } @else {
        <button matButton type="button" (click)="back()">Back</button>
        <button matButton="filled" type="button" (click)="submit()" [disabled]="busy()">
          {{ busy() ? 'Saving…' : submitLabel() }}
        </button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    .facts {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 0.375rem 1rem;
      margin: 0;
    }
    dt {
      color: var(--app-ink-soft);
      font-size: 0.875rem;
    }
    dd {
      margin: 0;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .link {
      color: var(--app-olive-dark);
      font-weight: 600;
    }
    .mono {
      font-family: ui-monospace, monospace;
    }
    .danger {
      color: var(--mat-sys-error);
    }
    .chip.on {
      background: color-mix(in srgb, var(--app-olive) 14%, transparent);
    }
  `,
})
export class DoctorAppointmentDialog {
  protected readonly a = inject<Appointment>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<DoctorAppointmentDialog, boolean | 'again'>);
  private readonly api = inject(BookingApi);
  private readonly worker = inject(WorkerApi);
  private readonly confirmDialog = inject(Confirm);
  private readonly toast = inject(Toast);
  private readonly prescriptions = inject(DoctorPrescriptions);
  private readonly router = inject(Router);

  protected readonly types = CONSULT_TYPES;
  protected readonly slot = slotLabel;
  protected readonly to12h = to12h;
  protected readonly tel = telUrl;
  protected readonly today = todayIst();
  protected readonly wa = (p: string) =>
    whatsappUrl(
      p.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1'),
      `Namaste ${this.a.patientName},` +
        (this.a.location === 'online' && this.a.meetingLink
          ? ` here is the video link for your consultation: ${this.a.meetingLink}`
          : ''),
    );

  /** Confirmed at some point, so the doctor has a care link to the patient's records. */
  protected readonly linked = () =>
    !!this.a.patientId &&
    ['CONFIRMED', 'RESCHEDULE_REQUESTED', 'CHECKED_IN', 'COMPLETED', 'NO_SHOW'].includes(
      this.a.status,
    );

  protected readonly mode = signal<Mode>('view');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected reason = '';
  protected refundRef = '';
  protected meetingLink = '';
  protected moveDate = '';
  protected moveStart = '';
  private readonly moveDay = signal('');

  protected readonly payLabel = computed(() => {
    const p = this.a.payment;
    if (p.mode === 'free') return 'no fee';
    if (p.mode === 'clinic') return 'pays at the clinic';
    if (p.verifiedAt) return 'UPI, verified';
    return p.utr ? 'UPI, to verify' : 'UPI, not paid yet';
  });

  /** Suggestions for a doctor reschedule: the free slots in their hours that day. */
  private readonly day = resource({
    params: () => (this.mode() === 'move' && this.moveDay() ? this.moveDay() : undefined),
    loader: ({ params }) => this.api.daySlots(this.a.doctorId, this.a.location, params),
  });
  protected readonly freeTimes = computed(() =>
    (valueOf(this.day)?.slots ?? []).filter((s) => s.available).map((s) => s.start),
  );

  protected can(action: 'decide' | 'reschedule-request' | 'move' | 'cancel' | 'visit' | 'refund') {
    const s = this.a.status;
    switch (action) {
      case 'decide':
        return s === 'REQUESTED' || s === 'PAYMENT_SUBMITTED';
      case 'reschedule-request':
        return s === 'RESCHEDULE_REQUESTED';
      case 'move':
        return ['REQUESTED', 'PAYMENT_SUBMITTED', 'CONFIRMED', 'RESCHEDULE_REQUESTED'].includes(s);
      case 'cancel':
        return [
          'HELD',
          'REQUESTED',
          'PAYMENT_SUBMITTED',
          'CONFIRMED',
          'RESCHEDULE_REQUESTED',
        ].includes(s);
      case 'visit':
        return (
          ['CONFIRMED', 'CHECKED_IN', 'RESCHEDULE_REQUESTED'].includes(s) &&
          this.a.date <= this.today
        );
      case 'refund':
        return this.a.refund?.status === 'pending';
    }
  }

  protected submitLabel(): string {
    return {
      view: '',
      reject: 'Reject booking',
      decline: 'Keep original time',
      cancel: 'Cancel appointment',
      move: 'Move appointment',
      refund: 'Save refund',
      meeting: this.meetingLink.trim() ? 'Save link' : 'Make a new link',
    }[this.mode()];
  }

  /** DOC-18: online visits that are still to happen. */
  protected readonly canMeet = () =>
    this.a.location === 'online' &&
    ['CONFIRMED', 'RESCHEDULE_REQUESTED', 'CHECKED_IN'].includes(this.a.status);

  protected startMeeting(): void {
    this.meetingLink = '';
    this.mode.set('meeting');
  }

  protected startMove(): void {
    this.moveDate = this.a.date;
    this.moveDay.set(this.a.date);
    this.mode.set('move');
  }

  /** From the visit day on, for visits that happened or are happening. */
  protected readonly canWriteRx = () =>
    this.linked() &&
    this.a.date <= this.today &&
    ['CONFIRMED', 'CHECKED_IN', 'COMPLETED'].includes(this.a.status);

  protected async writeRx(): Promise<void> {
    this.busy.set(true);
    try {
      const id = await this.prescriptions.draftForVisit(this.a);
      this.ref.close(false);
      await this.router.navigate(['/doctor/rx', id]);
    } catch (err) {
      this.toast.error(err, 'Could not start a prescription.');
    } finally {
      this.busy.set(false);
    }
  }

  protected again(): void {
    this.ref.close('again');
  }

  protected pickMoveDate(date: string): void {
    this.moveDate = date;
    this.moveStart = '';
    this.moveDay.set(date);
  }

  protected back(): void {
    this.error.set('');
    this.mode.set('view');
  }

  protected async confirmIt(force = false): Promise<void> {
    await this.run(
      () => this.api.confirm(this.a.id, force),
      'Confirmed. The patient has been told.',
      async (err) => {
        if (err instanceof ApiError && err.code === 'utr_reused') {
          const ok = await this.confirmDialog.ask({
            title: 'UTR used before',
            message: `${err.message} Confirm only if you can see this payment separately.`,
            confirmLabel: 'Confirm anyway',
          });
          if (ok) await this.confirmIt(true);
          return true;
        }
        return false;
      },
    );
  }

  protected decide(approve: boolean): Promise<void> {
    return this.run(
      () => this.api.decideReschedule(this.a.id, approve, this.reason.trim() || undefined),
      approve ? 'Moved to the new time.' : 'Original time kept.',
    );
  }

  protected visit(status: 'CHECKED_IN' | 'COMPLETED' | 'NO_SHOW'): Promise<void> {
    const msg = {
      CHECKED_IN: 'Checked in.',
      COMPLETED: 'Marked completed.',
      NO_SHOW: 'Marked as no-show.',
    };
    return this.run(() => this.api.setVisitStatus(this.a.id, status), msg[status]);
  }

  protected async submit(): Promise<void> {
    this.error.set('');
    const reason = this.reason.trim();
    switch (this.mode()) {
      case 'reject':
      case 'cancel':
        if (reason.length < 3) return this.error.set('Give the patient a short reason.');
        return this.run(
          () =>
            this.mode() === 'reject'
              ? this.api.reject(this.a.id, reason)
              : this.api.cancel(this.a.id, reason),
          this.mode() === 'reject'
            ? 'Rejected. The patient has been told.'
            : 'Cancelled. The patient has been told.',
        );
      case 'decline':
        return this.decide(false);
      case 'refund':
        if (this.refundRef.trim().length < 3) return this.error.set('Enter the refund reference.');
        return this.run(
          () => this.api.markRefunded(this.a.id, this.refundRef.trim(), reason),
          'Refund recorded.',
        );
      case 'meeting': {
        const link = this.meetingLink.trim();
        if (link && !/^https:\/\/\S+\.\S+$/.test(link))
          return this.error.set('Paste the full meeting link, starting with https://');
        return this.run(
          () => this.api.setMeeting(this.a.id, link || undefined),
          'Video link saved. The patient has been told.',
        );
      }
      case 'move':
        if (!this.moveDate || !/^\d{2}:\d{2}$/.test(this.moveStart))
          return this.error.set('Choose the new date and time.');
        return this.run(
          () => this.api.reschedule(this.a.id, this.moveDate, this.moveStart),
          'Moved. The patient has been told.',
        );
    }
  }

  protected async openProof(): Promise<void> {
    try {
      const blob = await this.worker.blob(`/files/${this.a.payment.screenshotFileId}`);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      this.toast.error(err, 'The screenshot could not be opened.');
    }
  }

  private async run(
    action: () => Promise<unknown>,
    done: string,
    handle?: (err: unknown) => Promise<boolean>,
  ): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      await action();
      this.toast.ok(done);
      this.ref.close(true);
    } catch (err) {
      if (handle && (await handle(err))) return;
      this.error.set(
        err instanceof ApiError ? err.message : 'That did not work. Please try again.',
      );
    } finally {
      this.busy.set(false);
    }
  }
}
