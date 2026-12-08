import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormField, form, maxLength, pattern, required, submit } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth.store';
import { valueOf } from '../../../shared/resource-value';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Skeleton } from '../../../shared/ui/skeleton';
import { Toast } from '../../../shared/ui/toast';
import { PatientStore } from '../data/patient-store';
import { FamilySection } from '../ui/family-section';
import { PrakritiCard } from '../ui/prakriti-card';
import { PrivacyPanel } from '../ui/privacy-panel';

interface Model {
  name: string;
  phone: string;
  dob: string;
  gender: '' | 'female' | 'male' | 'other';
  city: string;
  consent: boolean;
  allergies: string;
  conditions: string;
  medicines: string;
  lifestyle: string;
}

/** PAT-1: first-visit details and consent (DPDP Act 2023); edited later from here. */
@Component({
  selector: 'app-patient-profile',
  imports: [
    FamilySection,
    PrakritiCard,
    PrivacyPanel,
    PortalPage,
    FormField,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    RouterLink,
    Skeleton,
  ],
  template: `
    <app-portal-page
      [title]="isNew() ? 'A few details first' : 'Your details'"
      [description]="
        isNew()
          ? 'The doctor uses these to contact you and keep your records. You only do this once.'
          : 'Shared only with doctors you book.'
      "
    >
      @if (store.profile.isLoading() && !store.profile.hasValue()) {
        <app-skeleton label="Loading your details" [rows]="5" />
      } @else {
        <form class="panel" (submit)="save($event)" novalidate>
          <div class="app-form-grid">
            <div class="two">
              <mat-form-field>
                <mat-label>Full name</mat-label>
                <input matInput [formField]="f.name" autocomplete="name" />
                <mat-error>Enter your name.</mat-error>
              </mat-form-field>
              <mat-form-field>
                <mat-label>Mobile number</mat-label>
                <input
                  matInput
                  type="tel"
                  inputmode="tel"
                  [formField]="f.phone"
                  autocomplete="tel"
                  placeholder="98765 43210"
                />
                <mat-error>Enter a mobile number (digits, spaces, +).</mat-error>
              </mat-form-field>
            </div>
            <div class="three">
              <mat-form-field>
                <mat-label>Date of birth</mat-label>
                <input matInput type="date" [formField]="f.dob" [max]="today" />
              </mat-form-field>
              <mat-form-field>
                <mat-label>Gender</mat-label>
                <mat-select [formField]="f.gender">
                  <mat-option value="">Prefer not to say</mat-option>
                  <mat-option value="female">Female</mat-option>
                  <mat-option value="male">Male</mat-option>
                  <mat-option value="other">Other</mat-option>
                </mat-select>
              </mat-form-field>
              <mat-form-field>
                <mat-label>City</mat-label>
                <input matInput [formField]="f.city" autocomplete="address-level2" />
              </mat-form-field>
            </div>
          </div>
          @if (!isNew()) {
            <fieldset class="health">
              <legend>Health details (optional)</legend>
              <p class="m-0 text-sm text-ink-soft">
                Helps your doctor prepare. Only doctors treating you can see this.
              </p>
              <div class="two">
                <mat-form-field>
                  <mat-label>Allergies</mat-label>
                  <textarea matInput rows="2" [formField]="f.allergies"></textarea>
                </mat-form-field>
                <mat-form-field>
                  <mat-label>Long-term conditions</mat-label>
                  <textarea matInput rows="2" [formField]="f.conditions"></textarea>
                </mat-form-field>
                <mat-form-field>
                  <mat-label>Medicines you take now</mat-label>
                  <textarea matInput rows="2" [formField]="f.medicines"></textarea>
                </mat-form-field>
                <mat-form-field>
                  <mat-label>Lifestyle (sleep, diet, exercise)</mat-label>
                  <textarea matInput rows="2" [formField]="f.lifestyle"></textarea>
                </mat-form-field>
              </div>
            </fieldset>
          }
          @if (isNew()) {
            <mat-checkbox [formField]="f.consent">
              I agree to the clinic's
              <a routerLink="/terms" target="_blank">terms</a> and
              <a routerLink="/privacy" target="_blank">privacy notice</a>, and to doctors I book
              seeing my details and records.
            </mat-checkbox>
          }
          @if (error()) {
            <p class="m-0 text-sm text-error" role="alert">{{ error() }}</p>
          }
          <div class="flex justify-end">
            <button matButton="filled" type="submit" [disabled]="f().submitting()">
              {{ f().submitting() ? 'Saving…' : isNew() ? 'Continue' : 'Save' }}
            </button>
          </div>
        </form>
        @if (!isNew()) {
          <app-prakriti-card [code]="prakriti()" />
          <app-family-section />
          <app-privacy-panel />
        }
      }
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
    .health {
      display: grid;
      gap: 0.75rem;
      margin: 0;
      padding: 1rem 1.25rem 0.25rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-md);
    }
    .health legend {
      padding: 0 0.375rem;
      font-weight: 700;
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
  `,
})
export class PatientProfilePage {
  protected readonly store = inject(PatientStore);
  private readonly auth = inject(AuthStore);
  private readonly toast = inject(Toast);
  private readonly router = inject(Router);
  private readonly params = inject(ActivatedRoute).queryParamMap;
  private readonly next = toSignal(this.params.pipe(map((p) => p.get('next'))), {
    initialValue: null,
  });
  /** From the public Prakriti quiz (PAT-5). */
  protected readonly prakriti = toSignal(this.params.pipe(map((p) => p.get('prakriti'))), {
    initialValue: null,
  });

  protected readonly today = new Date().toISOString().slice(0, 10);
  protected readonly isNew = computed(
    () => !this.store.profile.isLoading() && !valueOf(this.store.profile),
  );
  protected readonly error = signal('');

  private readonly model = signal<Model>({
    name: '',
    phone: '',
    dob: '',
    gender: '',
    city: '',
    consent: false,
    allergies: '',
    conditions: '',
    medicines: '',
    lifestyle: '',
  });
  protected readonly f = form(this.model, (p) => {
    required(p.name);
    maxLength(p.name, 100);
    required(p.phone);
    pattern(p.phone, /^[+0-9 ()-]{7,20}$/);
    maxLength(p.city, 60);
    maxLength(p.allergies, 500);
    maxLength(p.conditions, 500);
    maxLength(p.medicines, 500);
    maxLength(p.lifestyle, 500);
  });

  constructor() {
    effect(() => {
      if (this.store.profile.isLoading()) return;
      const p = valueOf(this.store.profile);
      this.model.set({
        name: p?.name ?? this.auth.user()?.name ?? '',
        phone: p?.phone ?? '',
        dob: p?.dob ?? '',
        gender: p?.gender ?? '',
        city: p?.city ?? '',
        consent: false,
        allergies: p?.healthProfile?.allergies ?? '',
        conditions: p?.healthProfile?.conditions ?? '',
        medicines: p?.healthProfile?.medicines ?? '',
        lifestyle: p?.healthProfile?.lifestyle ?? '',
      });
    });
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set('');
    await submit(this.f, async () => {
      const m = this.model();
      const first = this.isNew();
      if (first && !m.consent) {
        this.error.set('Please agree to the terms and privacy notice to continue.');
        return;
      }
      try {
        await this.store.saveProfile({
          name: m.name.trim(),
          phone: m.phone.trim(),
          dob: m.dob || null,
          gender: m.gender || null,
          city: m.city.trim() || null,
          ...(first
            ? {}
            : {
                healthProfile: {
                  allergies: m.allergies.trim() || null,
                  conditions: m.conditions.trim() || null,
                  medicines: m.medicines.trim() || null,
                  lifestyle: m.lifestyle.trim() || null,
                },
              }),
        });
        this.toast.ok('Details saved.');
        const next = this.next();
        // Came from the quiz with no profile yet: stay to save the result.
        if (first && this.prakriti())
          await this.router.navigate([], { queryParams: { prakriti: this.prakriti() } });
        else if (first || next)
          await this.router.navigateByUrl(next?.startsWith('/patient') ? next : '/patient');
      } catch {
        this.error.set('Your details could not be saved. Please try again.');
      }
    });
  }
}
