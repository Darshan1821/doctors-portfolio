import { Component, Injector, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { LucideCalendarOff, LucideMapPin, LucidePencil, LucidePlus } from '@lucide/angular';
import { Clinic } from '../../../data/models';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Skeleton } from '../../../shared/ui/skeleton';
import { timingText } from '../../../data/site-content';
import { AdminData } from '../../../data/admin-data';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Toast } from '../../../shared/ui/toast';
import { ClinicDialog } from './clinic-dialog';
import { HolidaysDialog, HolidaysDialogData } from './holidays-dialog';

/** ADM-4: clinics shown on the website and used for bookings. Hidden, never deleted. */
@Component({
  selector: 'app-admin-clinics',
  imports: [
    PortalPage,
    MatButtonModule,
    MatSlideToggleModule,
    Skeleton,
    EmptyState,
    LucidePlus,
    LucidePencil,
    LucideCalendarOff,
    LucideMapPin,
  ],
  template: `
    <app-portal-page
      title="Clinics"
      description="Where patients can visit. Hidden clinics disappear from the website but keep their history."
    >
      <button actions matButton="filled" type="button" (click)="edit()">
        <svg lucidePlus matButtonIcon [size]="18" aria-hidden="true"></svg>Add clinic
      </button>

      @if (clinics.isLoading() && !clinics.hasValue()) {
        <app-skeleton label="Loading clinics" [rows]="4" />
      } @else if (clinics.error()) {
        <app-empty-state framed tone="error" title="Clinics could not be loaded">
          <button matButton="outlined" type="button" (click)="clinics.reload()">Retry</button>
        </app-empty-state>
      } @else if (!clinics.value()?.length) {
        <app-empty-state
          framed
          title="No clinics yet"
          message="Add the first clinic to show it on the website."
        />
      } @else {
        <ul class="list" aria-label="Clinics">
          @for (c of clinics.value(); track c.id) {
            <li class="item" [class.off]="!c.status">
              <div class="grid min-w-0 gap-1">
                <h2 class="m-0 text-xl">{{ c.name }}</h2>
                <p class="m-0 flex gap-2 text-sm text-ink-soft">
                  <svg lucideMapPin [size]="16" class="mt-0.5 shrink-0" aria-hidden="true"></svg>
                  <span
                    >{{ c.location.address
                    }}{{ c.location.city ? ', ' + c.location.city : '' }}</span
                  >
                </p>
                @for (t of c.timings; track $index) {
                  <p class="m-0 text-sm">
                    <strong>{{ t.label }}:</strong> {{ timing(t) }}
                  </p>
                }
              </div>
              <div class="controls">
                <mat-slide-toggle
                  [checked]="c.status"
                  [disabled]="busy() === c.id"
                  (change)="toggle(c, $event.checked)"
                  >{{ c.status ? 'Shown' : 'Hidden' }}</mat-slide-toggle
                >
                <button
                  matButton="outlined"
                  type="button"
                  (click)="edit(c)"
                  [attr.aria-label]="'Edit ' + c.name"
                >
                  <svg lucidePencil matButtonIcon [size]="16" aria-hidden="true"></svg>Edit
                </button>
                <button
                  matButton
                  type="button"
                  (click)="holidays(c)"
                  [attr.aria-label]="'Holidays at ' + c.name"
                >
                  <svg lucideCalendarOff matButtonIcon [size]="16" aria-hidden="true"></svg>Holidays
                </button>
              </div>
            </li>
          }
        </ul>
      }
    </app-portal-page>
  `,
  styles: `
    .list {
      display: grid;
      gap: 1rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .item {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 1rem;
      padding: 1.25rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
    }
    .item.off {
      background: var(--app-sand-light);
    }
    .controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 1rem;
    }
  `,
})
export class AdminClinicsPage {
  private readonly data = inject(AdminData);
  private readonly dialog = inject(MatDialog);
  // Dialogs attach to the root injector; pass ours so they see route providers (AdminData).
  private readonly injector = inject(Injector);
  private readonly toast = inject(Toast);
  protected readonly busy = signal<string | null>(null);
  protected readonly timing = timingText;

  protected readonly clinics = resource({
    loader: () => this.data.cachedList<Clinic>('clinics', { orderBy: ['name'] }),
  });

  protected edit(clinic?: Clinic): void {
    this.dialog
      .open(ClinicDialog, {
        injector: this.injector,
        data: clinic,
        width: '44rem',
        maxWidth: '96vw',
        autoFocus: 'first-tabbable',
      })
      .afterClosed()
      .subscribe((saved) => saved && this.clinics.reload());
  }

  protected holidays(clinic: Clinic): void {
    const data: HolidaysDialogData = { clinic, all: this.clinics.value() ?? [clinic] };
    this.dialog.open(HolidaysDialog, {
      injector: this.injector,
      data,
      width: '36rem',
      maxWidth: '96vw',
    });
  }

  protected async toggle(c: Clinic, status: boolean): Promise<void> {
    this.busy.set(c.id);
    try {
      await this.data.update(`clinics/${c.id}`, { status });
      this.toast.ok(status ? `${c.name} is shown on the website.` : `${c.name} is hidden.`);
    } catch (err) {
      this.toast.error(err);
    } finally {
      this.busy.set(null);
      this.clinics.reload();
    }
  }
}
