import { Component, Injector, computed, inject, resource } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatTabsModule } from '@angular/material/tabs';
import { LucidePlus } from '@lucide/angular';
import { FormularyItem, RxProtocol, TIME_LABELS } from '../../../data/clinical/rx';
import { valueOf } from '../../../shared/resource-value';
import { Confirm } from '../../../shared/ui/confirm-dialog';
import { EmptyState } from '../../../shared/ui/empty-state';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Skeleton } from '../../../shared/ui/skeleton';
import { Toast } from '../../../shared/ui/toast';
import { DoctorPrescriptions } from '../data/prescriptions';
import { MedicineDialog, ProtocolDialog } from '../ui/formulary-dialogs';
import { LetterheadDesigner } from '../ui/letterhead-designer';
import { WorkspaceGate } from '../ui/workspace-gate';

/** DOC-23/24: the doctor's medicines, protocols and prescription letterheads. */
@Component({
  selector: 'app-doctor-prescribing',
  imports: [
    PortalPage,
    WorkspaceGate,
    MatButtonModule,
    MatTabsModule,
    EmptyState,
    Skeleton,
    LetterheadDesigner,
    LucidePlus,
  ],
  template: `
    <app-portal-page
      title="Prescribing"
      description="Your medicine list, ready-made protocols, and how your prescriptions look on paper."
    >
      <app-workspace-gate>
        <mat-tab-group mat-stretch-tabs="false" animationDuration="150ms">
          <mat-tab label="Letterheads">
            <div class="tab">
              <app-letterhead-designer />
            </div>
          </mat-tab>

          <mat-tab label="Medicines">
            <div class="tab">
              <div class="flex flex-wrap items-center gap-3">
                <p class="m-0 flex-1 text-sm text-ink-soft">
                  Suggested as you type in a prescription, with their usual dose. Medicines you
                  prescribe are added here automatically.
                </p>
                <button matButton="filled" type="button" (click)="editMedicine(null)">
                  <svg lucidePlus matButtonIcon [size]="16" aria-hidden="true"></svg>Add medicine
                </button>
              </div>
              @if (meds.isLoading() && !meds.hasValue()) {
                <app-skeleton label="Loading medicines" [rows]="4" />
              } @else if (!medList().length) {
                <app-empty-state framed title="No medicines yet" />
              } @else {
                <ul class="rows" aria-label="Medicines">
                  @for (m of medList(); track m.id) {
                    <li>
                      <span class="grid min-w-0 flex-1">
                        <span class="font-semibold"
                          >{{ m.name }}{{ m.form ? ' · ' + m.form : '' }}</span
                        >
                        <span class="text-sm text-ink-soft">{{
                          dosing(m) || 'No usual dose'
                        }}</span>
                      </span>
                      <button matButton type="button" (click)="editMedicine(m)">Edit</button>
                      <button matButton type="button" (click)="removeMedicine(m)">Delete</button>
                    </li>
                  }
                </ul>
              }
            </div>
          </mat-tab>

          <mat-tab label="Protocols">
            <div class="tab">
              <div class="flex flex-wrap items-center gap-3">
                <p class="m-0 flex-1 text-sm text-ink-soft">
                  One-click sets for common conditions. In a prescription, use “Fill from…”.
                </p>
                <button matButton="filled" type="button" (click)="editProtocol(null)">
                  <svg lucidePlus matButtonIcon [size]="16" aria-hidden="true"></svg>New protocol
                </button>
              </div>
              @if (protos.isLoading() && !protos.hasValue()) {
                <app-skeleton label="Loading protocols" [rows]="3" />
              } @else if (!protoList().length) {
                <app-empty-state
                  framed
                  title="No protocols yet"
                  message="Create one here, or use “Save as protocol” while writing a prescription."
                />
              } @else {
                <ul class="rows" aria-label="Protocols">
                  @for (p of protoList(); track p.id) {
                    <li>
                      <span class="grid min-w-0 flex-1">
                        <span class="font-semibold">{{ p.name }}</span>
                        <span class="truncate text-sm text-ink-soft">{{ summary(p) }}</span>
                      </span>
                      <button matButton type="button" (click)="editProtocol(p)">Edit</button>
                      <button matButton type="button" (click)="removeProtocol(p)">Delete</button>
                    </li>
                  }
                </ul>
              }
            </div>
          </mat-tab>
        </mat-tab-group>
      </app-workspace-gate>
    </app-portal-page>
  `,
  styles: `
    .tab {
      display: grid;
      gap: 1rem;
      padding-top: 1rem;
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
    .rows li {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 3.5rem;
      padding: 0.5rem 0.75rem 0.5rem 1.25rem;
    }
    .rows li + li {
      border-top: 1px solid var(--mat-sys-outline-variant);
    }
  `,
})
export class DoctorPrescribingPage {
  private readonly rxs = inject(DoctorPrescriptions);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly confirm = inject(Confirm);
  private readonly toast = inject(Toast);

  protected readonly meds = resource({ loader: () => this.rxs.medicines() });
  protected readonly medList = computed(() =>
    [...(valueOf(this.meds) ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
  );
  protected readonly protos = resource({ loader: () => this.rxs.protocols() });
  protected readonly protoList = computed(() =>
    [...(valueOf(this.protos) ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
  );

  protected dosing(m: FormularyItem): string {
    return [
      m.dose,
      m.frequency,
      m.time ? TIME_LABELS[m.time].en : '',
      m.anupana && `with ${m.anupana}`,
      m.duration,
    ]
      .filter(Boolean)
      .join(' · ');
  }

  protected summary(p: RxProtocol): string {
    return p.medicines.map((m) => m.name).join(', ') || `${p.procedures.length} therapies`;
  }

  protected editMedicine(m: FormularyItem | null): void {
    this.dialog
      .open(MedicineDialog, { data: m, injector: this.injector, width: '36rem', maxWidth: '96vw' })
      .afterClosed()
      .subscribe((ok) => ok && this.meds.reload());
  }

  protected editProtocol(p: RxProtocol | null): void {
    this.dialog
      .open(ProtocolDialog, { data: p, injector: this.injector, width: '44rem', maxWidth: '96vw' })
      .afterClosed()
      .subscribe((ok) => ok && this.protos.reload());
  }

  protected async removeMedicine(m: FormularyItem): Promise<void> {
    if (
      !(await this.confirm.ask({
        title: `Delete ${m.name}?`,
        message: 'It is removed from your suggestions. Prescriptions already written keep it.',
        confirmLabel: 'Delete',
        destructive: true,
      }))
    )
      return;
    try {
      await this.rxs.removeMedicine(m.id);
      this.meds.reload();
    } catch (err) {
      this.toast.error(err, 'Could not delete.');
    }
  }

  protected async removeProtocol(p: RxProtocol): Promise<void> {
    if (
      !(await this.confirm.ask({
        title: `Delete “${p.name}”?`,
        message: 'Prescriptions already written are not changed.',
        confirmLabel: 'Delete',
        destructive: true,
      }))
    )
      return;
    try {
      await this.rxs.removeProtocol(p.id);
      this.protos.reload();
    } catch (err) {
      this.toast.error(err, 'Could not delete.');
    }
  }
}
