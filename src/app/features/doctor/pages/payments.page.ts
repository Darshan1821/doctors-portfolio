import { valueOf } from '../../../shared/resource-value';
import { Component, computed, effect, inject, resource, signal } from '@angular/core';
import {
  FormField,
  form,
  max,
  maxLength,
  min,
  pattern,
  required,
  submit,
} from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { FirestoreData } from '../../../data/firestore-data';
import { Clinic } from '../../../data/models';
import { ImageField } from '../../../shared/ui/image-field';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Skeleton } from '../../../shared/ui/skeleton';
import { Toast } from '../../../shared/ui/toast';
import { DEFAULT_SETTINGS, DoctorSettings } from '../data/doctor-models';
import { DoctorWorkspace } from '../data/workspace';
import { WorkspaceGate } from '../ui/workspace-gate';

interface Model {
  upiId: string;
  payeeName: string;
  paymentWindowMinutes: number;
  bookingHorizonDays: number | null;
  minLeadHours: number | null;
  cancelCutoffHours: number | null;
  onlinePrepay: boolean;
}

/** UPI virtual payment address, e.g. `clinicname@okhdfcbank`. */
const UPI_RE = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;

/** DOC-6, DOC-7: UPI details for prepayment, and the booking rules patients follow. */
@Component({
  selector: 'app-doctor-payments',
  imports: [
    PortalPage,
    WorkspaceGate,
    FormField,
    ImageField,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    Skeleton,
  ],
  template: `
    <app-portal-page
      title="Payments & booking"
      description="How patients pay you and the rules for booking, rescheduling and cancelling. Only you can see this page."
    >
      <app-workspace-gate>
        @if (settings.isLoading() && !settings.hasValue()) {
          <app-skeleton label="Loading settings" [rows]="6" />
        } @else {
          <form class="grid gap-6" (submit)="save($event)" novalidate>
            <fieldset class="panel">
              <legend>UPI payments</legend>
              <p class="m-0 text-sm text-ink-soft">
                Patients pay straight to this UPI ID from their own app, then enter the payment
                reference. You confirm the booking once you see the money. A business UPI ID works
                best: some apps refuse payment links to personal ones.
              </p>
              <div class="app-form-grid">
                <div class="two">
                  <mat-form-field>
                    <mat-label>UPI ID</mat-label>
                    <input matInput [formField]="f.upiId" placeholder="clinicname@okhdfcbank" />
                    <mat-error>Looks like name&#64;bank, with no spaces.</mat-error>
                  </mat-form-field>
                  <mat-form-field>
                    <mat-label>Name shown to payers</mat-label>
                    <input matInput [formField]="f.payeeName" placeholder="Dr. Shreya Patel" />
                    <mat-error>Required with a UPI ID (up to 60 characters).</mat-error>
                  </mat-form-field>
                </div>
                <mat-form-field subscriptSizing="dynamic" class="mb-3">
                  <mat-label>Time to pay after picking a slot</mat-label>
                  <mat-select [formField]="f.paymentWindowMinutes">
                    @for (m of [15, 30, 60, 120]; track m) {
                      <mat-option [value]="m">{{
                        m < 60 ? m + ' minutes' : m / 60 + ' hour' + (m > 60 ? 's' : '')
                      }}</mat-option>
                    }
                  </mat-select>
                  <mat-hint>The slot is held for this long, then released.</mat-hint>
                </mat-form-field>
                <app-image-field
                  label="UPI QR code (optional)"
                  target="doctor-profile"
                  hint="JPEG, PNG or WebP, up to 5 MB. Shown to patients at checkout. Without one, they get a QR made from your UPI ID with the amount filled in."
                  [(url)]="qr"
                />
              </div>
            </fieldset>

            <fieldset class="panel">
              <legend>Where patients may pay at the clinic</legend>
              @for (c of clinics(); track c.id) {
                <mat-slide-toggle
                  [checked]="payAtClinic()[c.id] ?? false"
                  (change)="setPayAtClinic(c.id, $event.checked)"
                  >{{ c.name }}: allow paying at the clinic</mat-slide-toggle
                >
              } @empty {
                <p class="m-0 text-sm text-ink-soft">Choose your clinics under Practice first.</p>
              }
              <mat-slide-toggle [formField]="f.onlinePrepay"
                >Online consultations must be paid in advance</mat-slide-toggle
              >
              <p class="m-0 text-sm text-ink-soft">
                Where paying at the clinic is off, patients must pay by UPI to confirm.
              </p>
            </fieldset>

            <fieldset class="panel">
              <legend>Booking rules</legend>
              <div class="app-form-grid">
                <div class="three">
                  <mat-form-field>
                    <mat-label>Book up to (days ahead)</mat-label>
                    <input matInput type="number" [formField]="f.bookingHorizonDays" />
                    <mat-error>1 to 90 days.</mat-error>
                  </mat-form-field>
                  <mat-form-field>
                    <mat-label>Earliest booking (hours ahead)</mat-label>
                    <input matInput type="number" [formField]="f.minLeadHours" />
                    <mat-error>0 to 72 hours.</mat-error>
                  </mat-form-field>
                  <mat-form-field>
                    <mat-label>Change or cancel until (hours before)</mat-label>
                    <input matInput type="number" [formField]="f.cancelCutoffHours" />
                    <mat-error>0 to 72 hours.</mat-error>
                  </mat-form-field>
                </div>
              </div>
              <p class="m-0 text-sm text-ink-soft">
                Patients may reschedule once, and only before the cut-off. You can always reschedule
                or cancel.
              </p>
            </fieldset>

            @if (error()) {
              <p class="m-0 text-sm text-error" role="alert">{{ error() }}</p>
            }
            <div class="actions">
              <button matButton="filled" type="submit" [disabled]="f().submitting()">
                {{ f().submitting() ? 'Saving…' : 'Save' }}
              </button>
            </div>
          </form>
        }
      </app-workspace-gate>
    </app-portal-page>
  `,
  styles: `
    .panel {
      display: grid;
      gap: 1rem;
      margin: 0;
      padding: 1.5rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
    }
    /* Float takes the legend off the border so it sits inside the card like a heading
       (as a grid child); the fieldset still names the group for screen readers. */
    legend {
      float: left;
      width: 100%;
      margin: 0;
      padding: 0;
      font-family: var(--app-font-display);
      font-size: 1.5rem;
      font-weight: 600;
      line-height: 1.2;
      color: var(--app-olive-dark);
    }
    .two,
    .three {
      display: grid;
      gap: 0 1rem;
    }
    @media (min-width: 640px) {
      .two {
        grid-template-columns: 1fr 1fr;
      }
      .three {
        grid-template-columns: repeat(3, 1fr);
      }
    }
    .actions {
      display: flex;
      justify-content: flex-end;
    }
  `,
})
export class DoctorPaymentsPage {
  private readonly ws = inject(DoctorWorkspace);
  private readonly data = inject(FirestoreData);
  private readonly toast = inject(Toast);

  protected readonly settings = resource({
    params: () => this.ws.id() || undefined,
    loader: () => this.data.cachedGet<DoctorSettings>(this.ws.path('private/settings')),
  });
  private readonly allClinics = resource({ loader: () => this.data.cachedList<Clinic>('clinics') });
  protected readonly clinics = computed(() => {
    const ids = new Set(valueOf(this.ws.profile)?.clinicIds ?? []);
    return (valueOf(this.allClinics) ?? []).filter((c) => ids.has(c.id));
  });

  protected readonly qr = signal<string | null>(null);
  protected readonly payAtClinic = signal<Record<string, boolean>>({});
  protected readonly error = signal('');

  private readonly model = signal<Model>(toModel(DEFAULT_SETTINGS));
  protected readonly f = form(this.model, (p) => {
    pattern(p.upiId, /^$|^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/);
    required(p.payeeName, { when: ({ valueOf }) => !!valueOf(p.upiId) });
    maxLength(p.payeeName, 60);
    required(p.bookingHorizonDays);
    min(p.bookingHorizonDays, 1);
    max(p.bookingHorizonDays, 90);
    required(p.minLeadHours);
    min(p.minLeadHours, 0);
    max(p.minLeadHours, 72);
    required(p.cancelCutoffHours);
    min(p.cancelCutoffHours, 0);
    max(p.cancelCutoffHours, 72);
  });

  constructor() {
    effect(() => {
      if (this.settings.isLoading()) return;
      const s = { ...DEFAULT_SETTINGS, ...(valueOf(this.settings) ?? {}) };
      this.model.set(toModel(s));
      this.qr.set(s.qrImageUrl ?? null);
      this.payAtClinic.set({ ...s.payAtClinic });
    });
  }

  protected setPayAtClinic(id: string, on: boolean): void {
    this.payAtClinic.update((m) => ({ ...m, [id]: on }));
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set('');
    await submit(this.f, async () => {
      const m = this.model();
      const upiId = m.upiId.trim();
      if (upiId && !UPI_RE.test(upiId)) return;
      const clinicIds = new Set(valueOf(this.ws.profile)?.clinicIds ?? []);
      const payAtClinic = Object.fromEntries(
        Object.entries(this.payAtClinic()).filter(([id]) => clinicIds.has(id)),
      );
      const needsUpi = m.onlinePrepay || [...clinicIds].some((id) => !payAtClinic[id]);
      if (needsUpi && !upiId) {
        this.error.set(
          'Add a UPI ID, or allow paying at the clinic everywhere and turn off online prepayment.',
        );
        return;
      }
      try {
        await this.data.set(this.ws.path('private/settings'), {
          upiId: upiId || null,
          payeeName: m.payeeName.trim() || null,
          qrImageUrl: this.qr(),
          paymentWindowMinutes: m.paymentWindowMinutes,
          bookingHorizonDays: Number(m.bookingHorizonDays),
          minLeadHours: Number(m.minLeadHours),
          cancelCutoffHours: Number(m.cancelCutoffHours),
          payAtClinic,
          onlinePrepay: m.onlinePrepay,
        });
        this.settings.reload();
        this.toast.ok('Payments and booking rules saved.');
      } catch {
        this.error.set('Your settings could not be saved. Please try again.');
      }
    });
  }
}

function toModel(s: DoctorSettings): Model {
  return {
    upiId: s.upiId ?? '',
    payeeName: s.payeeName ?? '',
    paymentWindowMinutes: s.paymentWindowMinutes,
    bookingHorizonDays: s.bookingHorizonDays,
    minLeadHours: s.minLeadHours,
    cancelCutoffHours: s.cancelCutoffHours,
    onlinePrepay: s.onlinePrepay,
  };
}
