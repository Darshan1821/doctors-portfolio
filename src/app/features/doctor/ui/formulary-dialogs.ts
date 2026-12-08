import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { LucidePlus, LucideX } from '@lucide/angular';
import {
  DoseTime,
  FormularyItem,
  RxMedicine,
  RxProtocol,
  TIME_LABELS,
  cleanContent,
  emptyContent,
} from '../../../data/clinical/rx';
import { Toast } from '../../../shared/ui/toast';
import { DoctorPrescriptions } from '../data/prescriptions';

const TIMES = Object.entries(TIME_LABELS).map(([k, v]) => ({ key: k as DoseTime, label: v.en }));
const blankMedicine = (): RxMedicine => ({
  name: '',
  form: '',
  dose: '',
  frequency: '',
  time: '',
  anupana: '',
  duration: '',
  notes: '',
});

/** DOC-23: one medicine in the doctor's formulary with its usual dosing. */
@Component({
  selector: 'app-medicine-dialog',
  imports: [
    FormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
  ],
  template: `
    <h2 mat-dialog-title>{{ d ? 'Edit medicine' : 'Add medicine' }}</h2>
    <mat-dialog-content>
      <form class="app-form-grid" id="med" (submit)="save($event)" novalidate>
        <mat-form-field>
          <mat-label>Name</mat-label>
          <input matInput name="name" [(ngModel)]="m.name" maxlength="120" required />
        </mat-form-field>
        <div class="two">
          <mat-form-field>
            <mat-label>Form</mat-label>
            <input
              matInput
              name="form"
              [(ngModel)]="m.form"
              maxlength="40"
              placeholder="Vati, churna…"
            />
          </mat-form-field>
          <mat-form-field>
            <mat-label>Usual dose</mat-label>
            <input matInput name="dose" [(ngModel)]="m.dose" maxlength="60" />
          </mat-form-field>
          <mat-form-field>
            <mat-label>How often</mat-label>
            <input
              matInput
              name="freq"
              [(ngModel)]="m.frequency"
              maxlength="40"
              placeholder="1-0-1"
            />
          </mat-form-field>
          <mat-form-field>
            <mat-label>When</mat-label>
            <mat-select name="time" [(ngModel)]="m.time">
              <mat-option value="">—</mat-option>
              @for (t of times; track t.key) {
                <mat-option [value]="t.key">{{ t.label }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Anupana</mat-label>
            <input matInput name="anupana" [(ngModel)]="m.anupana" maxlength="80" />
          </mat-form-field>
          <mat-form-field>
            <mat-label>Duration</mat-label>
            <input matInput name="duration" [(ngModel)]="m.duration" maxlength="60" />
          </mat-form-field>
        </div>
        @if (error()) {
          <p class="m-0 text-sm text-error" role="alert">{{ error() }}</p>
        }
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close>Cancel</button>
      <button matButton="filled" type="submit" form="med" [disabled]="busy()">Save</button>
    </mat-dialog-actions>
  `,
  styles: `
    .two {
      display: grid;
      gap: 0 1rem;
    }
    @media (min-width: 560px) {
      .two {
        grid-template-columns: 1fr 1fr;
      }
    }
  `,
})
export class MedicineDialog {
  protected readonly d = inject<FormularyItem | null>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<MedicineDialog, boolean>);
  private readonly rxs = inject(DoctorPrescriptions);
  protected readonly times = TIMES;
  protected m: RxMedicine = { ...blankMedicine(), ...(this.d ?? {}) };
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    const [m] = cleanContent({ ...emptyContent(), medicines: [this.m] }).medicines;
    if (!m) return this.error.set('Enter the medicine name.');
    this.busy.set(true);
    try {
      await this.rxs.saveMedicine(m, this.d?.id);
      this.ref.close(true);
    } catch {
      this.error.set('Could not save. Please try again.');
    } finally {
      this.busy.set(false);
    }
  }
}

/** DOC-23: a protocol (one-click prescription set). */
@Component({
  selector: 'app-protocol-dialog',
  imports: [
    FormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    LucidePlus,
    LucideX,
  ],
  template: `
    <h2 mat-dialog-title>{{ d ? 'Edit protocol' : 'New protocol' }}</h2>
    <mat-dialog-content>
      <form class="app-form-grid" id="proto" (submit)="save($event)" novalidate>
        <mat-form-field>
          <mat-label>Name (usually the condition)</mat-label>
          <input matInput name="name" [(ngModel)]="name" maxlength="80" required />
        </mat-form-field>
        <h3 class="m-0 text-base">Medicines</h3>
        @for (m of meds; track $index; let i = $index) {
          <div class="med">
            <mat-form-field subscriptSizing="dynamic" class="wide">
              <mat-label>Medicine</mat-label>
              <input matInput [name]="'n' + i" [(ngModel)]="m.name" maxlength="120" />
            </mat-form-field>
            <mat-form-field subscriptSizing="dynamic">
              <mat-label>Dose</mat-label>
              <input matInput [name]="'d' + i" [(ngModel)]="m.dose" maxlength="60" />
            </mat-form-field>
            <mat-form-field subscriptSizing="dynamic">
              <mat-label>How often</mat-label>
              <input matInput [name]="'f' + i" [(ngModel)]="m.frequency" maxlength="40" />
            </mat-form-field>
            <mat-form-field subscriptSizing="dynamic">
              <mat-label>When</mat-label>
              <mat-select [name]="'t' + i" [(ngModel)]="m.time">
                <mat-option value="">—</mat-option>
                @for (t of times; track t.key) {
                  <mat-option [value]="t.key">{{ t.label }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
            <mat-form-field subscriptSizing="dynamic">
              <mat-label>Anupana</mat-label>
              <input matInput [name]="'a' + i" [(ngModel)]="m.anupana" maxlength="80" />
            </mat-form-field>
            <mat-form-field subscriptSizing="dynamic">
              <mat-label>Duration</mat-label>
              <input matInput [name]="'u' + i" [(ngModel)]="m.duration" maxlength="60" />
            </mat-form-field>
            <button
              matIconButton
              type="button"
              (click)="meds.splice(i, 1)"
              aria-label="Remove medicine"
            >
              <svg lucideX [size]="18" aria-hidden="true"></svg>
            </button>
          </div>
        }
        <button matButton type="button" class="justify-self-start" (click)="meds.push(blank())">
          <svg lucidePlus matButtonIcon [size]="16" aria-hidden="true"></svg>Add medicine
        </button>
        <div class="two mt-2">
          <mat-form-field>
            <mat-label>Pathya: take</mat-label>
            <textarea matInput name="pathya" rows="3" [(ngModel)]="pathya"></textarea>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Apathya: avoid</mat-label>
            <textarea matInput name="apathya" rows="3" [(ngModel)]="apathya"></textarea>
          </mat-form-field>
        </div>
        <mat-form-field>
          <mat-label>Vihara / lifestyle</mat-label>
          <textarea matInput name="vihara" rows="2" [(ngModel)]="vihara"></textarea>
        </mat-form-field>
        <mat-form-field>
          <mat-label>Tests advised</mat-label>
          <textarea matInput name="inv" rows="2" [(ngModel)]="investigations"></textarea>
        </mat-form-field>
        @if (error()) {
          <p class="m-0 text-sm text-error" role="alert">{{ error() }}</p>
        }
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" mat-dialog-close>Cancel</button>
      <button matButton="filled" type="submit" form="proto" [disabled]="busy()">Save</button>
    </mat-dialog-actions>
  `,
  styles: `
    .med {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr)) auto;
      gap: 0.5rem;
      align-items: center;
      padding-bottom: 0.75rem;
      border-bottom: 1px dashed var(--mat-sys-outline-variant);
    }
    .med .wide {
      grid-column: 1 / 3;
    }
    .two {
      display: grid;
      gap: 0 1rem;
    }
    @media (min-width: 560px) {
      .two {
        grid-template-columns: 1fr 1fr;
      }
    }
  `,
})
export class ProtocolDialog {
  protected readonly d = inject<RxProtocol | null>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<ProtocolDialog, boolean>);
  private readonly rxs = inject(DoctorPrescriptions);
  private readonly toast = inject(Toast);
  protected readonly times = TIMES;
  protected readonly blank = blankMedicine;

  protected name = this.d?.name ?? '';
  protected meds: RxMedicine[] = structuredClone(this.d?.medicines ?? [blankMedicine()]);
  protected pathya = this.d?.pathya ?? '';
  protected apathya = this.d?.apathya ?? '';
  protected vihara = this.d?.vihara ?? '';
  protected investigations = this.d?.investigations ?? '';
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    const c = cleanContent({
      ...emptyContent(),
      medicines: this.meds,
      procedures: this.d?.procedures ?? [],
      pathya: this.pathya,
      apathya: this.apathya,
      vihara: this.vihara,
      investigations: this.investigations,
    });
    if (this.name.trim().length < 2) return this.error.set('Give the protocol a name.');
    if (!c.medicines.length && !c.procedures.length)
      return this.error.set('Add at least one medicine.');
    this.busy.set(true);
    try {
      await this.rxs.saveProtocol(
        {
          name: this.name.trim().slice(0, 80),
          medicines: c.medicines,
          procedures: c.procedures,
          pathya: c.pathya,
          apathya: c.apathya,
          vihara: c.vihara,
          investigations: c.investigations,
        },
        this.d?.id,
      );
      this.ref.close(true);
    } catch (err) {
      this.toast.error(err, 'Could not save the protocol.');
    } finally {
      this.busy.set(false);
    }
  }
}
