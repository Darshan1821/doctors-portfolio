import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { LucideDownload, LucideShieldCheck } from '@lucide/angular';
import { download } from '../../../data/booking/booking-ui';
import { todayIst } from '../../../shared/time/ist';
import { Confirm } from '../../../shared/ui/confirm-dialog';
import { Toast } from '../../../shared/ui/toast';
import { PatientStore } from '../data/patient-store';

/** PAT-7 (DPDP Act 2023): download everything, or ask the clinic to close the account. */
@Component({
  selector: 'app-privacy-panel',
  imports: [
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    RouterLink,
    LucideDownload,
    LucideShieldCheck,
  ],
  template: `
    <section class="panel" aria-labelledby="priv-h">
      <h2 id="priv-h" class="m-0 flex items-center gap-2 text-xl">
        <svg lucideShieldCheck [size]="20" aria-hidden="true" class="text-olive"></svg>Your data
      </h2>
      <p class="m-0 text-sm text-ink-soft">
        See the <a routerLink="/privacy">privacy notice</a> for what we keep and why.
      </p>
      <div class="grid gap-2">
        <h3 class="m-0 text-base">Download a copy</h3>
        <p class="m-0 text-sm text-ink-soft">
          Your details, family members, appointments, prescriptions, report list and feedback, in
          one file (JSON).
        </p>
        <button
          matButton="outlined"
          type="button"
          class="justify-self-start"
          (click)="exportAll()"
          [disabled]="exporting()"
        >
          <svg lucideDownload matButtonIcon [size]="16" aria-hidden="true"></svg>
          {{ exporting() ? 'Preparing…' : 'Download my data' }}
        </button>
      </div>
      <div class="grid gap-2 border-t pt-4">
        <h3 class="m-0 text-base">Close my account</h3>
        @if (sent()) {
          <p class="m-0 text-sm" role="status">
            Your request was sent. The clinic will confirm by email.
          </p>
        } @else {
          <p class="m-0 text-sm text-ink-soft">
            The clinic closes your sign-in. By law, medical records (prescriptions, reports, visits)
            are kept, but they are no longer used to contact you.
          </p>
          <mat-form-field subscriptSizing="dynamic">
            <mat-label>Reason (optional)</mat-label>
            <input matInput name="reason" maxlength="500" [(ngModel)]="reason" />
          </mat-form-field>
          <button
            matButton
            type="button"
            class="danger justify-self-start"
            (click)="deactivate()"
            [disabled]="busy()"
          >
            Request account closure
          </button>
        }
      </div>
    </section>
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
    .border-t {
      border-top: 1px solid var(--mat-sys-outline-variant);
    }
    .danger {
      color: var(--mat-sys-error);
    }
  `,
})
export class PrivacyPanel {
  private readonly store = inject(PatientStore);
  private readonly confirm = inject(Confirm);
  private readonly toast = inject(Toast);
  protected reason = '';
  protected readonly exporting = signal(false);
  protected readonly busy = signal(false);
  protected readonly sent = signal(false);

  protected async exportAll(): Promise<void> {
    this.exporting.set(true);
    try {
      const data = await this.store.exportData();
      download(
        new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
        `my-clinic-data-${todayIst()}.json`,
      );
    } catch (err) {
      this.toast.error(err, 'Your data could not be prepared. Please try again.');
    } finally {
      this.exporting.set(false);
    }
  }

  protected async deactivate(): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Close your account?',
      message:
        'The clinic will close your sign-in and confirm by email. Download your data first if you want a copy.',
      confirmLabel: 'Send request',
      destructive: true,
    });
    if (!ok) return;
    this.busy.set(true);
    try {
      await this.store.requestDeactivation(this.reason.trim());
      this.sent.set(true);
    } catch (err) {
      this.toast.error(err, 'The request could not be sent.');
    } finally {
      this.busy.set(false);
    }
  }
}
