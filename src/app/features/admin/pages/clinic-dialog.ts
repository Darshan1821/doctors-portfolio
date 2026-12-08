import { Component, inject, signal } from '@angular/core';
import {
  FormField,
  applyEach,
  form,
  max,
  maxLength,
  min,
  pattern,
  required,
  submit,
} from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { LucidePlus, LucideTrash2 } from '@lucide/angular';
import { Clinic } from '../../../data/models';
import { slugify } from '../../../data/slug';
import { AdminApi } from '../data/admin-api';
import { AdminData } from '../../../data/admin-data';
import { ImageField } from '../../../shared/ui/image-field';
import { Toast } from '../../../shared/ui/toast';

interface ClinicModel {
  name: string;
  address: string;
  city: string;
  state: string;
  latitude: number | null;
  longitude: number | null;
  phone: string;
  reviewUrl: string;
  timings: { label: string; from: string; to: string }[];
}

const fromClinic = (c?: Clinic): ClinicModel => ({
  name: c?.name ?? '',
  address: c?.location.address ?? '',
  city: c?.location.city ?? 'Rajkot',
  state: c?.location.state ?? 'Gujarat',
  latitude: c?.location.latitude ?? null,
  longitude: c?.location.longitude ?? null,
  phone: c?.phone ?? '',
  reviewUrl: c?.reviewUrl ?? '',
  timings: c?.timings.map((t) => ({ label: t.label, from: t.from ?? '', to: t.to ?? '' })) ?? [
    { label: 'Monday to Saturday', from: '10:00', to: '13:00' },
  ],
});

/** Add / edit a clinic (ADM-4). Field names match the legacy admin portal. */
@Component({
  selector: 'app-clinic-dialog',
  imports: [
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    FormField,
    ImageField,
    LucidePlus,
    LucideTrash2,
  ],
  template: `
    <h2 mat-dialog-title>{{ clinic ? 'Edit clinic' : 'Add clinic' }}</h2>
    <form (submit)="save($event)" novalidate>
      <mat-dialog-content>
        <div class="app-form-grid">
          <mat-form-field>
            <mat-label>Clinic name</mat-label>
            <input matInput [formField]="f.name" cdkFocusInitial />
            <mat-error>Enter the clinic name.</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Address</mat-label>
            <textarea matInput [formField]="f.address" rows="2"></textarea>
            <mat-error>Enter the address.</mat-error>
          </mat-form-field>
          <div class="grid gap-x-3 sm:grid-cols-2">
            <mat-form-field>
              <mat-label>City</mat-label>
              <input matInput [formField]="f.city" />
            </mat-form-field>
            <mat-form-field>
              <mat-label>State</mat-label>
              <input matInput [formField]="f.state" />
            </mat-form-field>
            <mat-form-field>
              <mat-label>Latitude</mat-label>
              <input matInput type="number" step="any" [formField]="f.latitude" />
              <mat-hint>From Google Maps: right-click the place</mat-hint>
              <mat-error>Between -90 and 90.</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Longitude</mat-label>
              <input matInput type="number" step="any" [formField]="f.longitude" />
              <mat-error>Between -180 and 180.</mat-error>
            </mat-form-field>
          </div>
          <mat-form-field>
            <mat-label>Clinic phone (optional)</mat-label>
            <input matInput type="tel" [formField]="f.phone" />
            <mat-error>Enter a valid phone number.</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Google review link (optional)</mat-label>
            <input matInput type="url" inputmode="url" [formField]="f.reviewUrl" />
            <mat-hint
              >Google Business Profile → Ask for reviews → copy the link. Patients see it after they
              rate a visit here.</mat-hint
            >
            <mat-error>Paste the full link, starting with https://</mat-error>
          </mat-form-field>

          <fieldset class="timings">
            <legend>Timings</legend>
            @for (t of f.timings; track $index; let i = $index) {
              <div class="timing">
                <mat-form-field class="label">
                  <mat-label>Days</mat-label>
                  <input matInput [formField]="t.label" placeholder="Monday to Saturday" />
                  <mat-error>Required.</mat-error>
                </mat-form-field>
                <mat-form-field>
                  <mat-label>From</mat-label>
                  <input matInput type="time" [formField]="t.from" />
                </mat-form-field>
                <mat-form-field>
                  <mat-label>To</mat-label>
                  <input matInput type="time" [formField]="t.to" />
                </mat-form-field>
                <button
                  matIconButton
                  type="button"
                  (click)="removeTiming(i)"
                  [attr.aria-label]="'Remove timing ' + (i + 1)"
                >
                  <svg lucideTrash2 [size]="18" aria-hidden="true"></svg>
                </button>
              </div>
            }
            <button matButton type="button" (click)="addTiming()">
              <svg lucidePlus matButtonIcon [size]="18" aria-hidden="true"></svg>Add timing
            </button>
          </fieldset>

          <app-image-field label="Clinic photo (optional)" target="clinic" [(url)]="photo" />

          @if (error()) {
            <p class="m-0 text-sm text-error" role="alert">{{ error() }}</p>
          }
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close>Cancel</button>
        <button matButton="filled" type="submit" [disabled]="f().submitting()">
          {{ f().submitting() ? 'Saving…' : 'Save' }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .timings {
      display: grid;
      gap: 0.25rem;
      margin: 0.5rem 0 1rem;
      padding: 0.75rem 1rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-md);
    }
    legend {
      padding-inline: 0.25rem;
      font-weight: 700;
    }
    .timing {
      display: grid;
      grid-template-columns: 1fr 1fr auto;
      gap: 0 0.75rem;
      align-items: start;
    }
    .timing .label {
      grid-column: 1 / -1;
    }
    @media (min-width: 600px) {
      .timing {
        grid-template-columns: 2fr 1fr 1fr auto;
      }
      .timing .label {
        grid-column: auto;
      }
    }
  `,
})
export class ClinicDialog {
  protected readonly clinic = inject<Clinic | undefined>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<ClinicDialog, boolean>);
  private readonly data = inject(AdminData);
  private readonly toast = inject(Toast);
  protected readonly api = inject(AdminApi);

  protected readonly photo = signal<string | null>(this.clinic?.photoUrls?.[0] ?? null);
  protected readonly error = signal('');
  private readonly model = signal<ClinicModel>(fromClinic(this.clinic));
  protected readonly f = form(this.model, (p) => {
    required(p.name);
    maxLength(p.name, 200);
    required(p.address);
    maxLength(p.address, 500);
    required(p.latitude);
    min(p.latitude, -90);
    max(p.latitude, 90);
    required(p.longitude);
    min(p.longitude, -180);
    max(p.longitude, 180);
    pattern(p.phone, /^$|^[+0-9 ()-]{7,20}$/);
    pattern(p.reviewUrl, /^$|^https:\/\/[^\s]+\.[^\s]+$/);
    maxLength(p.reviewUrl, 500);
    applyEach(p.timings, (t) => {
      required(t.label);
      maxLength(t.label, 80);
    });
  });

  protected addTiming(): void {
    this.model.update((m) => ({ ...m, timings: [...m.timings, { label: '', from: '', to: '' }] }));
  }

  protected removeTiming(i: number): void {
    this.model.update((m) => ({ ...m, timings: m.timings.filter((_, j) => j !== i) }));
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set('');
    await submit(this.f, async () => {
      const m = this.model();
      const data = {
        name: m.name.trim(),
        slug: this.clinic?.slug || slugify(m.name),
        location: {
          address: m.address.trim(),
          city: m.city.trim(),
          state: m.state.trim(),
          latitude: Number(m.latitude),
          longitude: Number(m.longitude),
        },
        timings: m.timings.map((t) => ({
          label: t.label.trim(),
          ...(t.from ? { from: t.from } : {}),
          ...(t.to ? { to: t.to } : {}),
        })),
        phone: m.phone.trim() || null,
        reviewUrl: m.reviewUrl.trim() || null,
        photoUrls: this.photo() ? [this.photo()] : [],
      };
      try {
        if (this.clinic) await this.data.update(`clinics/${this.clinic.id}`, data);
        else await this.data.create('clinics', { ...data, status: true });
        this.toast.ok(this.clinic ? 'Clinic updated.' : 'Clinic added.');
        this.ref.close(true);
      } catch {
        this.error.set('The clinic could not be saved. Please try again.');
      }
    });
  }
}
