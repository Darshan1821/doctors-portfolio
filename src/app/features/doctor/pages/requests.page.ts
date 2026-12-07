import { Component, Injector, computed, inject, resource } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { slotLabel } from '../../../data/booking/booking-ui';
import { Appointment } from '../../../data/booking/types';
import { valueOf } from '../../../shared/resource-value';
import { EmptyState } from '../../../shared/ui/empty-state';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Skeleton } from '../../../shared/ui/skeleton';
import { StatusChip } from '../../../shared/ui/status-chip';
import { DoctorBookings } from '../data/bookings';
import { DoctorAppointmentDialog } from '../ui/appointment-dialog';
import { WorkspaceGate } from '../ui/workspace-gate';

const DAY = 24 * 3_600_000;

/** DOC-12: everything waiting on the doctor, soonest first, plus refunds still owed. */
@Component({
  selector: 'app-doctor-requests',
  imports: [PortalPage, WorkspaceGate, MatButtonModule, EmptyState, Skeleton, StatusChip],
  template: `
    <app-portal-page
      title="Requests"
      description="Check payments in your bank or UPI app, then confirm. Patients are told straight away."
    >
      <app-workspace-gate>
        @if (list.isLoading() && !list.hasValue()) {
          <app-skeleton label="Loading requests" [rows]="4" />
        } @else if (list.error()) {
          <app-empty-state framed tone="error" title="Requests could not be loaded">
            <button matButton="outlined" type="button" (click)="list.reload()">Retry</button>
          </app-empty-state>
        } @else if (!total()) {
          <app-empty-state
            framed
            title="All caught up"
            message="New bookings, payments to check and reschedule requests appear here."
          />
        } @else {
          @for (g of groups(); track g.title) {
            @if (g.items.length) {
              <section class="grid gap-3" [attr.aria-label]="g.title">
                <h2 class="m-0 text-xl">{{ g.title }} ({{ g.items.length }})</h2>
                <p class="m-0 text-sm text-ink-soft">{{ g.hint }}</p>
                <ul class="cards">
                  @for (a of g.items; track a.id) {
                    <li>
                      <button type="button" class="card" (click)="open(a)">
                        <span class="grid min-w-0 flex-1 gap-0.5 text-left">
                          <span class="font-semibold">{{ a.patientName }}</span>
                          <span class="text-sm">{{ slot(a) }} · {{ a.locationName }}</span>
                          @if (a.reschedule) {
                            <span class="text-sm">Wants: {{ slot(a.reschedule) }}</span>
                          }
                          @if (a.payment.utr) {
                            <span class="text-sm text-ink-soft"
                              >₹{{ a.payment.amount }} · UTR {{ a.payment.utr }}</span
                            >
                          }
                        </span>
                        @if (soon(a)) {
                          <span class="soon">Soon</span>
                        }
                        <app-status-chip [status]="a.status" />
                      </button>
                    </li>
                  }
                </ul>
              </section>
            }
          }
        }
      </app-workspace-gate>
    </app-portal-page>
  `,
  styles: `
    .cards {
      display: grid;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .card {
      display: flex;
      width: 100%;
      align-items: center;
      gap: 0.75rem;
      padding: 1rem 1.25rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
      color: var(--app-ink);
      font: inherit;
      cursor: pointer;
    }
    .card:hover {
      border-color: var(--app-olive);
    }
    .card:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 2px;
    }
    .soon {
      padding: 0.125rem 0.5rem;
      border-radius: 999px;
      background: color-mix(in srgb, var(--mat-sys-error) 12%, transparent);
      color: var(--mat-sys-error);
      font-size: 0.75rem;
      font-weight: 700;
    }
  `,
})
export class DoctorRequestsPage {
  private readonly bookings = inject(DoctorBookings);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  protected readonly slot = slotLabel;

  protected readonly list = resource({
    loader: async () => {
      const [pending, refunds] = await Promise.all([
        this.bookings.needingAction(),
        this.bookings.refundsDue(),
      ]);
      return { pending, refunds };
    },
  });

  protected readonly groups = computed(() => {
    const v = valueOf(this.list);
    const by = (s: string) => (v?.pending ?? []).filter((a) => a.status === s);
    return [
      {
        title: 'Payments to check',
        hint: 'Find the amount and the note in your bank or UPI app, then confirm.',
        items: by('PAYMENT_SUBMITTED'),
      },
      {
        title: 'Booking requests',
        hint: 'Pay-at-clinic or free bookings waiting for you to accept.',
        items: by('REQUESTED'),
      },
      {
        title: 'Reschedule requests',
        hint: 'The original time stays booked until you decide.',
        items: by('RESCHEDULE_REQUESTED'),
      },
      {
        title: 'Refunds to send',
        hint: 'Send the money back by UPI, then record the reference.',
        items: v?.refunds ?? [],
      },
    ];
  });
  protected readonly total = computed(() => this.groups().reduce((n, g) => n + g.items.length, 0));

  protected soon(a: Appointment): boolean {
    return new Date(a.startAt).getTime() - Date.now() < DAY;
  }

  protected open(a: Appointment): void {
    this.dialog
      .open(DoctorAppointmentDialog, {
        data: a,
        injector: this.injector,
        width: '36rem',
        maxWidth: '96vw',
      })
      .afterClosed()
      .subscribe((changed) => changed && this.list.reload());
  }
}
