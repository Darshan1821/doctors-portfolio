import { Component, computed, inject, input, resource } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { slotLabel } from '../../../data/booking/booking-ui';
import { CONSULT_TYPES } from '../../../data/booking/types';
import { valueOf } from '../../../shared/resource-value';
import { PrintPage } from '../../../shared/print/print-page';
import { EmptyState } from '../../../shared/ui/empty-state';
import { formatDateTime } from '../../../shared/ui/format';
import { Skeleton } from '../../../shared/ui/skeleton';
import { PatientStore } from '../data/patient-store';

/** PAT-32: payment receipt for a UPI-paid appointment the doctor confirmed. */
@Component({
  selector: 'app-receipt-print',
  imports: [PrintPage, EmptyState, Skeleton, MatButtonModule, RouterLink],
  template: `
    @if (appt.isLoading()) {
      <div class="p-6"><app-skeleton label="Loading receipt" [rows]="6" /></div>
    } @else if (!a()) {
      <div class="p-6">
        <app-empty-state
          framed
          tone="error"
          title="No receipt for this appointment"
          message="Receipts are available once the doctor confirms a UPI payment."
        >
          <a matButton="outlined" routerLink="/patient/records">Records</a>
        </app-empty-state>
      </div>
    } @else {
      <app-print-page paper="A5">
        <a toolbar matButton routerLink="/patient/records">Back</a>
        <div class="receipt">
          <header>
            <p class="brand">{{ a()!.locationName }}</p>
            <p>{{ a()!.doctorName }}</p>
          </header>
          <h1>Payment receipt</h1>
          <dl>
            <dt>Receipt no.</dt>
            <dd class="mono">{{ a()!.payment.ref }}</dd>
            <dt>Paid on</dt>
            <dd>{{ when(a()!.payment.submittedAt ?? a()!.payment.verifiedAt) }}</dd>
            <dt>Received from</dt>
            <dd>{{ a()!.patientName }}</dd>
            <dt>For</dt>
            <dd>{{ types[a()!.type] }} with {{ a()!.doctorName }}<br />{{ slot(a()!) }}</dd>
            <dt>Paid by</dt>
            <dd>
              UPI · UTR <span class="mono">{{ a()!.payment.utr }}</span>
            </dd>
          </dl>
          <p class="amount">₹{{ a()!.payment.amount }}</p>
          @if (a()!.refund?.status === 'refunded') {
            <p class="refund">
              Refunded on {{ when(a()!.refund!.at)
              }}{{ a()!.refund!.ref ? ' (ref ' + a()!.refund!.ref + ')' : '' }}
            </p>
          }
          <p class="note">
            Computer-generated receipt; no signature required. Payment confirmed by the doctor on
            {{ when(a()!.payment.verifiedAt) }}.
          </p>
        </div>
      </app-print-page>
    }
  `,
  styles: `
    .receipt {
      display: grid;
      gap: 1rem;
      color: #1d1d1b;
      font-size: 10.5pt;
    }
    header {
      border-bottom: 2pt solid var(--app-olive);
      padding-bottom: 0.5rem;
    }
    header p {
      margin: 0;
    }
    .brand {
      font-family: var(--app-font-display), serif;
      font-size: 1.5em;
      font-weight: 600;
      color: var(--app-olive-dark);
    }
    h1 {
      margin: 0;
      font-size: 1.2em;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 0.4rem 1rem;
      margin: 0;
    }
    dt {
      color: #555;
    }
    dd {
      margin: 0;
    }
    .amount {
      margin: 0;
      padding: 0.5rem 0.75rem;
      border: 1pt solid #999;
      font-size: 1.6em;
      font-weight: 700;
      text-align: right;
    }
    .refund {
      margin: 0;
      color: #b3261e;
      font-weight: 700;
    }
    .note {
      margin: 0;
      font-size: 0.8em;
      color: #666;
    }
    .mono {
      font-family: ui-monospace, monospace;
    }
  `,
})
export class ReceiptPrintPage {
  readonly id = input.required<string>();
  private readonly store = inject(PatientStore);
  protected readonly slot = slotLabel;
  protected readonly when = formatDateTime;
  protected readonly types = CONSULT_TYPES;

  protected readonly appt = resource({
    params: () => this.id(),
    loader: ({ params }) => this.store.appointment(params).catch(() => undefined),
  });
  protected readonly a = computed(() => {
    const a = valueOf(this.appt);
    return a?.payment.mode === 'upi' && a.payment.verifiedAt ? a : undefined;
  });
}
