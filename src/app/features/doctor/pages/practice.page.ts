import { valueOf } from '../../../shared/resource-value';
import { Component, computed, effect, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { FirestoreData } from '../../../data/firestore-data';
import { Clinic, Treatment, TreatmentCategory } from '../../../data/models';
import { EmptyState } from '../../../shared/ui/empty-state';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Skeleton } from '../../../shared/ui/skeleton';
import { Toast } from '../../../shared/ui/toast';
import { DoctorWorkspace } from '../data/workspace';
import { WorkspaceGate } from '../ui/workspace-gate';

/** Fees are whole rupees; `online` is the key for video consults. */
const ONLINE = 'online';

/** DOC-4, DOC-5: where the doctor consults, their fees, and the treatments they offer. */
@Component({
  selector: 'app-doctor-practice',
  imports: [
    PortalPage,
    WorkspaceGate,
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatSlideToggleModule,
    Skeleton,
    EmptyState,
  ],
  template: `
    <app-portal-page
      title="Practice"
      description="Choose the clinics you consult at, your fees, and the treatments you offer. Patients can book only these."
    >
      <app-workspace-gate>
        @if (catalogue.isLoading() && !catalogue.hasValue()) {
          <app-skeleton label="Loading clinics and treatments" [rows]="6" />
        } @else if (catalogue.error()) {
          <app-empty-state framed tone="error" title="Clinics and treatments could not be loaded">
            <button matButton="outlined" type="button" (click)="catalogue.reload()">Retry</button>
          </app-empty-state>
        } @else {
          <section class="panel" aria-labelledby="cl">
            <h2 id="cl" class="m-0 text-2xl">Clinics and fees</h2>
            <ul class="rows">
              @for (c of clinics(); track c.id) {
                <li class="row">
                  <mat-checkbox
                    [checked]="clinicIds().has(c.id)"
                    (change)="toggleClinic(c.id, $event.checked)"
                  >
                    <span class="font-semibold">{{ c.name }}</span>
                    <span class="block text-sm text-ink-soft">{{ c.location.address }}</span>
                  </mat-checkbox>
                  @if (clinicIds().has(c.id)) {
                    <mat-form-field class="fee" subscriptSizing="dynamic">
                      <mat-label>Fee (₹)</mat-label>
                      <input
                        matInput
                        type="number"
                        min="0"
                        step="50"
                        [ngModel]="fees()[c.id]"
                        (ngModelChange)="setFee(c.id, $event)"
                        [attr.aria-label]="'Consultation fee at ' + c.name"
                      />
                    </mat-form-field>
                  }
                </li>
              }
              <li class="row">
                <mat-slide-toggle [checked]="online()" (change)="online.set($event.checked)">
                  <span class="font-semibold">Online consultations</span>
                </mat-slide-toggle>
                @if (online()) {
                  <mat-form-field class="fee" subscriptSizing="dynamic">
                    <mat-label>Fee (₹)</mat-label>
                    <input
                      matInput
                      type="number"
                      min="0"
                      step="50"
                      [ngModel]="fees()['online']"
                      (ngModelChange)="setFee('online', $event)"
                      aria-label="Online consultation fee"
                    />
                  </mat-form-field>
                }
              </li>
            </ul>
            <p class="m-0 text-sm text-ink-soft">
              Set opening hours for each clinic under Availability. A fee of 0 means free.
            </p>
          </section>

          <section class="panel" aria-labelledby="tr">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="tr" class="m-0 text-2xl">Treatments you offer</h2>
              <span class="text-sm text-ink-soft">{{ treatmentIds().size }} chosen</span>
            </div>
            @for (g of groups(); track g.category.id) {
              <fieldset class="group">
                <legend>{{ g.category.name }}</legend>
                @for (t of g.items; track t.id) {
                  <div class="treatment">
                    <mat-checkbox
                      [checked]="treatmentIds().has(t.id)"
                      (change)="toggleTreatment(t.id, $event.checked)"
                      >{{ t.name }}</mat-checkbox
                    >
                    @if (treatmentIds().has(t.id)) {
                      <mat-form-field class="note" subscriptSizing="dynamic">
                        <mat-label>Note for patients (optional)</mat-label>
                        <input
                          matInput
                          maxlength="160"
                          [ngModel]="notes()[t.id] ?? ''"
                          (ngModelChange)="setNote(t.id, $event)"
                          placeholder="e.g. 7-day course, 60 minutes a session"
                        />
                      </mat-form-field>
                    }
                  </div>
                }
              </fieldset>
            }
          </section>

          @if (error()) {
            <p class="m-0 text-sm text-error" role="alert">{{ error() }}</p>
          }
          <div class="actions">
            <button matButton="filled" type="button" (click)="save()" [disabled]="saving()">
              {{ saving() ? 'Saving…' : 'Save practice' }}
            </button>
          </div>
        }
      </app-workspace-gate>
    </app-portal-page>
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
    .rows {
      display: grid;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem 1rem;
      min-height: 64px;
      padding: 0.5rem 0;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    .row:last-child {
      border-bottom: 0;
    }
    .fee {
      width: 9rem;
    }
    .group {
      display: grid;
      gap: 0.25rem;
      margin: 0;
      padding: 0.75rem 1rem 1rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-md);
    }
    legend {
      padding-inline: 0.25rem;
      font-weight: 700;
    }
    .treatment {
      display: grid;
      gap: 0.25rem 1rem;
      align-items: center;
    }
    @media (min-width: 768px) {
      .treatment {
        grid-template-columns: minmax(14rem, 1fr) 2fr;
      }
    }
    .note {
      width: 100%;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
    }
  `,
})
export class DoctorPracticePage {
  private readonly ws = inject(DoctorWorkspace);
  private readonly data = inject(FirestoreData);
  private readonly toast = inject(Toast);

  protected readonly catalogue = resource({
    loader: async () => {
      const [clinics, categories, treatments] = await Promise.all([
        this.data.cachedList<Clinic>('clinics'),
        this.data.cachedList<TreatmentCategory>('treatment-categories'),
        this.data.cachedList<Treatment>('treatments'),
      ]);
      return { clinics, categories, treatments };
    },
  });

  protected readonly clinicIds = signal(new Set<string>());
  protected readonly treatmentIds = signal(new Set<string>());
  protected readonly fees = signal<Record<string, number>>({});
  protected readonly notes = signal<Record<string, string>>({});
  protected readonly online = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');

  /** Active clinics, plus any inactive one the doctor still has selected. */
  protected readonly clinics = computed(() =>
    (valueOf(this.catalogue)?.clinics ?? [])
      .filter((c) => c.status || this.clinicIds().has(c.id))
      .sort((a, b) => a.name.localeCompare(b.name)),
  );
  protected readonly groups = computed(() => {
    const c = valueOf(this.catalogue);
    if (!c) return [];
    const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
    return c.categories
      .filter((cat) => cat.status)
      .sort(byName)
      .map((category) => ({
        category,
        items: c.treatments
          .filter(
            (t) => t.categoryId === category.id && (t.status || this.treatmentIds().has(t.id)),
          )
          .sort(byName),
      }))
      .filter((g) => g.items.length);
  });

  constructor() {
    effect(() => {
      const p = valueOf(this.ws.profile);
      if (!p) return;
      this.clinicIds.set(new Set(p.clinicIds));
      this.treatmentIds.set(new Set(p.treatmentIds ?? []));
      this.fees.set({ ...(p.fees ?? {}) });
      this.notes.set({ ...(p.treatmentNotes ?? {}) });
      this.online.set(p.fees?.[ONLINE] !== undefined);
    });
  }

  protected toggleClinic(id: string, on: boolean): void {
    this.clinicIds.update((s) => toggled(s, id, on));
  }
  protected toggleTreatment(id: string, on: boolean): void {
    this.treatmentIds.update((s) => toggled(s, id, on));
  }
  protected setFee(key: string, value: number | string | null): void {
    this.fees.update((f) => ({ ...f, [key]: Number(value) }));
  }
  protected setNote(id: string, value: string): void {
    this.notes.update((n) => ({ ...n, [id]: value }));
  }

  protected async save(): Promise<void> {
    this.error.set('');
    const clinicIds = [...this.clinicIds()];
    const keys = [...clinicIds, ...(this.online() ? [ONLINE] : [])];
    const fees: Record<string, number> = {};
    for (const k of keys) {
      const v = this.fees()[k];
      if (v === undefined || Number.isNaN(v) || v < 0 || v > 100000 || !Number.isInteger(v)) {
        this.error.set('Enter a whole-rupee fee (0 to 1,00,000) for each clinic you chose.');
        return;
      }
      fees[k] = v;
    }
    const treatmentIds = [...this.treatmentIds()];
    const treatmentNotes = Object.fromEntries(
      treatmentIds
        .map((id) => [id, (this.notes()[id] ?? '').trim().slice(0, 160)] as const)
        .filter(([, n]) => n),
    );
    this.saving.set(true);
    try {
      await this.ws.updateProfile({ clinicIds, treatmentIds, fees, treatmentNotes });
      this.toast.ok('Practice saved.');
    } catch (err) {
      this.toast.error(err, 'Your practice could not be saved. Please try again.');
    } finally {
      this.saving.set(false);
    }
  }
}

function toggled(set: Set<string>, id: string, on: boolean): Set<string> {
  const next = new Set(set);
  if (on) next.add(id);
  else next.delete(id);
  return next;
}
