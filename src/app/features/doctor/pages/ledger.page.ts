import { Component, computed, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { RouterLink } from '@angular/router';
import { LucideChevronLeft, LucideChevronRight, LucideDownload } from '@lucide/angular';
import { dayLabel, download, to12h } from '../../../data/booking/booking-ui';
import {
  KIND_LABEL,
  LedgerRow,
  ledgerCsv,
  ledgerRow,
  ledgerTotals,
  monthDays,
  shiftMonth,
} from '../../../data/booking/ledger';
import { valueOf } from '../../../shared/resource-value';
import { todayIst } from '../../../shared/time/ist';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Pill, PillTone } from '../../../shared/ui/pill';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Skeleton } from '../../../shared/ui/skeleton';
import { DoctorBookings } from '../data/bookings';

type View = 'money' | 'check' | 'refunds' | 'all';

const TONE: Record<LedgerRow['kind'], PillTone> = {
  'upi-received': 'success',
  'upi-to-verify': 'warn',
  'clinic-collected': 'info',
  'clinic-due': 'muted',
  free: 'muted',
  none: 'muted',
};

const inr = (n: number) => '₹' + n.toLocaleString('en-IN');

/** DOC-41: money in and out for one month, with a CSV for the accountant. */
@Component({
  selector: 'app-doctor-ledger',
  imports: [
    PortalPage,
    MatButtonModule,
    MatButtonToggleModule,
    RouterLink,
    EmptyState,
    Pill,
    Skeleton,
    LucideChevronLeft,
    LucideChevronRight,
    LucideDownload,
  ],
  template: `
    <app-portal-page
      title="Ledger"
      description="Payments for your appointments by month. UPI payments count once you have checked them; clinic payments are assumed taken when the visit is marked done."
    >
      <div actions>
        <button matButton="outlined" type="button" (click)="csv()" [disabled]="!rows().length">
          <svg lucideDownload matButtonIcon [size]="16" aria-hidden="true"></svg>Download CSV
        </button>
      </div>

      <div class="month" role="group" aria-label="Month">
        <button matIconButton type="button" (click)="move(-1)" aria-label="Previous month">
          <svg lucideChevronLeft [size]="20" aria-hidden="true"></svg>
        </button>
        <h2 class="m-0 text-xl" aria-live="polite">{{ monthName() }}</h2>
        <button
          matIconButton
          type="button"
          (click)="move(1)"
          [disabled]="month() >= thisMonth"
          aria-label="Next month"
        >
          <svg lucideChevronRight [size]="20" aria-hidden="true"></svg>
        </button>
      </div>

      @if (list.isLoading() && !list.hasValue()) {
        <app-skeleton label="Loading payments" [rows]="5" />
      } @else if (list.error()) {
        <app-empty-state framed tone="error" title="Payments could not be loaded">
          <button matButton="outlined" type="button" (click)="list.reload()">Retry</button>
        </app-empty-state>
      } @else {
        @let t = totals();
        <dl class="tiles">
          <div class="tile main">
            <dt>Received</dt>
            <dd>{{ inr(t.net) }}</dd>
            <dd class="sub">
              after {{ inr(t.refunded) }} refunded · {{ t.visits }}
              {{ t.visits === 1 ? 'visit' : 'visits' }}
            </dd>
          </div>
          <div class="tile">
            <dt>UPI checked</dt>
            <dd>{{ inr(t.upiReceived) }}</dd>
          </div>
          <div class="tile">
            <dt>At the clinic</dt>
            <dd>{{ inr(t.clinicCollected) }}</dd>
            @if (t.clinicDue) {
              <dd class="sub">{{ inr(t.clinicDue) }} still to collect</dd>
            }
          </div>
          <div class="tile" [class.attn]="t.upiToVerify">
            <dt>UPI to check</dt>
            <dd>{{ inr(t.upiToVerify) }}</dd>
            @if (t.upiToVerify) {
              <dd class="sub">
                <a routerLink="/doctor/requests" class="link">Check in Requests</a>
              </dd>
            }
          </div>
          <div class="tile" [class.attn]="t.refundsDue">
            <dt>Refunds owed</dt>
            <dd>{{ inr(t.refundsDue) }}</dd>
            @if (t.refundsDue) {
              <dd class="sub">
                <a routerLink="/doctor/requests" class="link">Record in Requests</a>
              </dd>
            }
          </div>
        </dl>

        <mat-button-toggle-group
          [value]="view()"
          (change)="view.set($event.value)"
          aria-label="Show"
          class="justify-self-start"
        >
          <mat-button-toggle value="money">Money in</mat-button-toggle>
          <mat-button-toggle value="check">To check</mat-button-toggle>
          <mat-button-toggle value="refunds">Refunds</mat-button-toggle>
          <mat-button-toggle value="all">All</mat-button-toggle>
        </mat-button-toggle-group>

        @if (!shown().length) {
          <app-empty-state framed [title]="emptyTitle()" />
        } @else {
          <div class="table-wrap" role="region" aria-label="Payments" tabindex="0">
            <table class="table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Patient</th>
                  <th scope="col">Place</th>
                  <th scope="col">How</th>
                  <th scope="col" class="num">Amount</th>
                  <th scope="col">Refund</th>
                </tr>
              </thead>
              <tbody>
                @for (r of shown(); track r.a.id) {
                  <tr>
                    <td class="nowrap">
                      {{ day(r.a.date) }}<span class="text-ink-soft"> · {{ time(r.a.start) }}</span>
                    </td>
                    <td>{{ r.a.patientName }}</td>
                    <td>{{ r.a.locationName }}</td>
                    <td>
                      <app-pill [tone]="tone[r.kind]">{{ label[r.kind] }}</app-pill>
                      @if (r.a.payment.utr) {
                        <span class="block text-xs text-ink-soft">UTR {{ r.a.payment.utr }}</span>
                      }
                    </td>
                    <td class="num">{{ r.a.payment.amount ? inr(r.a.payment.amount) : '—' }}</td>
                    <td>
                      @if (r.refunded) {
                        {{ inr(r.refunded) }} sent
                        <span class="block text-xs text-ink-soft">{{ r.a.refund?.ref }}</span>
                      } @else if (r.refundDue) {
                        <app-pill tone="danger">{{ inr(r.refundDue) }} owed</app-pill>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      }
    </app-portal-page>
  `,
  styles: `
    .month {
      display: flex;
      align-items: center;
      gap: 0.25rem;
    }
    .month h2 {
      min-width: 10rem;
      text-align: center;
    }
    .tiles {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
      gap: 0.75rem;
      margin: 0;
    }
    .tile {
      display: grid;
      align-content: start;
      gap: 0.125rem;
      padding: 1rem 1.25rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
    }
    .tile dt {
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--app-ink-soft);
    }
    .tile dd {
      margin: 0;
    }
    .tile dd:not(.sub) {
      font-size: 1.5rem;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .tile.main {
      background: color-mix(in srgb, var(--app-olive) 9%, #fff);
      border-color: color-mix(in srgb, var(--app-olive) 30%, transparent);
    }
    .tile.attn {
      border-color: var(--app-gold);
    }
    .sub {
      font-size: 0.8125rem;
      color: var(--app-ink-soft);
    }
    .link {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      margin-block: -0.625rem;
      color: var(--app-olive-dark);
      font-weight: 600;
    }
    .table-wrap {
      overflow-x: auto;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
    }
    .table-wrap:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
    }
    .table {
      width: 100%;
      min-width: 44rem;
      border-collapse: collapse;
      font-size: 0.9375rem;
    }
    th {
      padding: 0.75rem 1rem;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
      font-size: 0.8125rem;
      font-weight: 700;
      text-align: left;
      color: var(--app-ink-soft);
    }
    td {
      padding: 0.625rem 1rem;
      vertical-align: top;
    }
    tbody tr + tr td {
      border-top: 1px solid var(--mat-sys-outline-variant);
    }
    .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .nowrap {
      white-space: nowrap;
    }
  `,
})
export class DoctorLedgerPage {
  private readonly bookings = inject(DoctorBookings);
  protected readonly inr = inr;
  protected readonly day = (d: string) => dayLabel(d, { weekday: undefined });
  protected readonly time = to12h;
  protected readonly label = KIND_LABEL;
  protected readonly tone = TONE;
  protected readonly thisMonth = todayIst().slice(0, 7);

  protected readonly month = signal(this.thisMonth);
  protected readonly view = signal<View>('money');

  /** One query per month (days in chunks of 30): one read per appointment. */
  protected readonly list = resource({
    params: () => this.month(),
    loader: ({ params }) => this.bookings.onDays(monthDays(params)),
  });
  protected readonly rows = computed(() => (valueOf(this.list) ?? []).map(ledgerRow));
  protected readonly totals = computed(() => ledgerTotals(this.rows()));
  protected readonly shown = computed(() => {
    const rows = this.rows();
    switch (this.view()) {
      case 'money':
        return rows.filter((r) => r.kind === 'upi-received' || r.kind === 'clinic-collected');
      case 'check':
        return rows.filter((r) => r.kind === 'upi-to-verify' || r.kind === 'clinic-due');
      case 'refunds':
        return rows.filter((r) => r.refundDue || r.refunded);
      default:
        return rows;
    }
  });
  protected readonly monthName = computed(() =>
    new Date(`${this.month()}-15T00:00:00Z`).toLocaleDateString('en-IN', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }),
  );
  protected readonly emptyTitle = computed(
    () =>
      ({
        money: 'No money received this month yet',
        check: 'Nothing to check or collect',
        refunds: 'No refunds this month',
        all: 'No appointments this month',
      })[this.view()],
  );

  protected move(by: number): void {
    this.month.set(shiftMonth(this.month(), by));
  }

  protected csv(): void {
    download(
      new Blob([ledgerCsv(this.rows())], { type: 'text/csv;charset=utf-8' }),
      `ledger-${this.month()}.csv`,
    );
  }
}
