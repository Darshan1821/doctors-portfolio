import { Component, Injector, computed, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { LucideSearch, LucideUserPlus } from '@lucide/angular';
import { dayLabel } from '../../../data/booking/booking-ui';
import { CareLink } from '../../../data/clinical/types';
import { valueOf } from '../../../shared/resource-value';
import { todayIst } from '../../../shared/time/ist';
import { EmptyState } from '../../../shared/ui/empty-state';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Skeleton } from '../../../shared/ui/skeleton';
import { DoctorPatients } from '../data/patients';
import { WalkInDialog, WalkInDialogData } from '../ui/walk-in-dialog';
import { WorkspaceGate } from '../ui/workspace-gate';

/** DOC-20: patients the doctor has booked (care-linked only), searchable by name or phone. */
@Component({
  selector: 'app-doctor-patients',
  imports: [
    PortalPage,
    WorkspaceGate,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    RouterLink,
    EmptyState,
    Skeleton,
    LucideSearch,
    LucideUserPlus,
  ],
  template: `
    <app-portal-page
      title="Patients"
      description="Everyone you have seen or booked. Open a patient for their visits, reports and your notes."
    >
      <app-workspace-gate>
        <div class="flex flex-wrap items-center gap-3">
          <mat-form-field class="search" subscriptSizing="dynamic">
            <mat-label>Search by name or phone</mat-label>
            <svg lucideSearch matPrefix [size]="18" aria-hidden="true" class="ml-3"></svg>
            <input
              matInput
              type="search"
              [value]="q()"
              (input)="q.set($any($event.target).value)"
              autocomplete="off"
            />
          </mat-form-field>
          <button matButton="filled" type="button" (click)="newPatient()">
            <svg lucideUserPlus matButtonIcon [size]="16" aria-hidden="true"></svg>New patient
          </button>
        </div>

        @if (list.isLoading() && !list.hasValue()) {
          <app-skeleton label="Loading patients" [rows]="5" />
        } @else if (list.error()) {
          <app-empty-state framed tone="error" title="Patients could not be loaded">
            <button matButton="outlined" type="button" (click)="list.reload()">Retry</button>
          </app-empty-state>
        } @else if (!all().length) {
          <app-empty-state
            framed
            title="No patients yet"
            message="Patients appear here once you confirm a booking or add a walk-in."
          />
        } @else if (!shown().length) {
          <app-empty-state framed [title]="'No patient matches “' + q() + '”'" />
        } @else {
          <p class="m-0 text-sm text-ink-soft" aria-live="polite">
            {{ shown().length }} of {{ all().length }} patients
          </p>
          <ul class="rows" aria-label="Patients">
            @for (p of shown(); track p.id) {
              <li>
                <a class="row" [routerLink]="['/doctor/patients', p.patientId]">
                  <span class="avatar" aria-hidden="true">{{ initials(p.patientName) }}</span>
                  <span class="grid min-w-0 flex-1">
                    <span class="truncate font-semibold">{{ p.patientName }}</span>
                    <span class="text-sm text-ink-soft">{{ p.patientPhone || 'No phone' }}</span>
                  </span>
                  @if (p.lastBookedDate) {
                    <span class="text-right text-sm">
                      <span class="block text-ink-soft">{{ when(p.lastBookedDate) }}</span>
                      {{ day(p.lastBookedDate) }}
                    </span>
                  }
                </a>
              </li>
            }
          </ul>
        }
      </app-workspace-gate>
    </app-portal-page>
  `,
  styles: `
    .search {
      flex: 1 1 18rem;
      max-width: 28rem;
    }
    .rows {
      display: grid;
      margin: 0;
      padding: 0;
      list-style: none;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
      overflow: hidden;
    }
    .rows li + li {
      border-top: 1px solid var(--mat-sys-outline-variant);
    }
    .row {
      display: flex;
      align-items: center;
      gap: 0.875rem;
      min-height: 4rem;
      padding: 0.625rem 1.25rem;
      color: var(--app-ink);
      text-decoration: none;
    }
    .row:hover {
      background: color-mix(in srgb, var(--app-olive) 6%, transparent);
    }
    .row:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: -2px;
    }
    .avatar {
      display: grid;
      place-items: center;
      flex: none;
      width: 2.5rem;
      height: 2.5rem;
      border-radius: 999px;
      background: color-mix(in srgb, var(--app-olive) 16%, #fff);
      color: var(--app-olive-dark);
      font-weight: 700;
      font-size: 0.875rem;
    }
  `,
})
export class DoctorPatientsPage {
  private readonly patients = inject(DoctorPatients);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);

  protected readonly today = todayIst();
  protected readonly day = dayLabel;
  protected when(date: string): string {
    return date === this.today ? 'Today' : date > this.today ? 'Next' : 'Last';
  }
  protected readonly q = signal('');
  protected readonly list = resource({ loader: () => this.patients.list() });
  protected readonly all = computed<CareLink[]>(() => valueOf(this.list) ?? []);
  protected readonly shown = computed(() => {
    const q = this.q().trim().toLowerCase();
    if (!q) return this.all();
    const digits = q.replace(/\D/g, '');
    return this.all().filter(
      (p) =>
        p.patientName.toLowerCase().includes(q) ||
        (digits.length >= 3 && (p.patientPhone ?? '').replace(/\D/g, '').includes(digits)),
    );
  });

  protected initials(name: string): string {
    return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('');
  }

  protected newPatient(): void {
    const data: WalkInDialogData = {};
    this.dialog
      .open(WalkInDialog, { data, injector: this.injector, width: '40rem', maxWidth: '96vw' })
      .afterClosed()
      .subscribe((ok) => ok && this.list.reload());
  }
}
