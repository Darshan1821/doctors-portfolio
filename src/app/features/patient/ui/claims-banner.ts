import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { LucideFolderSearch } from '@lucide/angular';
import { dayLabel } from '../../../data/booking/booking-ui';
import { Confirm } from '../../../shared/ui/confirm-dialog';
import { Toast } from '../../../shared/ui/toast';
import { ClaimCandidate, PatientStore } from '../data/patient-store';

/**
 * PRD §6.4: "We found records from Dr X". Shown when a doctor entered this
 * person's (Google-verified) email for a walk-in or phone booking.
 */
@Component({
  selector: 'app-claims-banner',
  imports: [MatButtonModule, LucideFolderSearch],
  template: `
    @for (c of store.claims.value() ?? []; track c.patientId) {
      <section class="banner" [attr.aria-labelledby]="'claim-' + c.patientId">
        <svg lucideFolderSearch [size]="26" aria-hidden="true" class="flex-none text-olive"></svg>
        <div class="grid min-w-0 flex-1 gap-1">
          <h2 [id]="'claim-' + c.patientId" class="m-0 text-lg">
            We found records for {{ c.name }}
          </h2>
          <p class="m-0 text-sm text-ink-soft">{{ summary(c) }}</p>
        </div>
        <button
          matButton="filled"
          type="button"
          (click)="take(c)"
          [disabled]="busy() === c.patientId"
        >
          {{ busy() === c.patientId ? 'Adding…' : 'These are mine' }}
        </button>
      </section>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
    .banner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem 1rem;
      padding: 1.25rem 1.5rem;
      border: 1px solid color-mix(in srgb, var(--app-gold) 60%, transparent);
      border-radius: var(--app-radius-lg);
      background: color-mix(in srgb, var(--app-gold) 10%, #fff);
    }
  `,
})
export class ClaimsBanner {
  protected readonly store = inject(PatientStore);
  private readonly confirm = inject(Confirm);
  private readonly toast = inject(Toast);
  protected readonly busy = signal<string | null>(null);
  protected readonly day = (d: string) => dayLabel(d, { weekday: undefined });

  constructor() {
    this.store.checkClaims.set(true);
  }

  protected summary(c: ClaimCandidate): string {
    const visits = `${c.visits} ${c.visits === 1 ? 'visit' : 'visits'}`;
    const who = c.doctors.length ? ` with ${c.doctors.join(', ')}` : '';
    const last = c.lastVisit ? `, last on ${this.day(c.lastVisit)}` : '';
    return `${visits}${who}${last}. Add them to your account to see past prescriptions and reports here.`;
  }

  protected async take(c: ClaimCandidate): Promise<void> {
    const ok = await this.confirm.ask({
      title: `Add ${c.name}'s records to your account?`,
      message:
        'Only do this if these are your records. Their appointments, prescriptions and reports will then show in your account.',
      confirmLabel: 'Yes, these are mine',
    });
    if (!ok) return;
    this.busy.set(c.patientId);
    try {
      const n = await this.store.claim(c.patientId);
      this.toast.ok(n ? `Done. ${n} ${n === 1 ? 'record' : 'records'} added.` : 'Done.');
    } catch (err) {
      this.toast.error(err, 'The records could not be added.');
    } finally {
      this.busy.set(null);
    }
  }
}
