import { valueOf } from '../../../shared/resource-value';
import { Component, computed, inject, resource, signal } from '@angular/core';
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
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { LucideCircleCheck, LucideClock, LucideFileUp, LucideTriangleAlert } from '@lucide/angular';
import { ApiError } from '../../../core/api/worker-api';
import { AuthStore } from '../../../core/auth/auth.store';
import { FirestoreData } from '../../../data/firestore-data';
import { formatDateTime } from '../../../shared/ui/format';
import { ResponsiveImage } from '../../../shared/ui/responsive-image';
import { Skeleton } from '../../../shared/ui/skeleton';
import { Toast, errorMessage } from '../../../shared/ui/toast';
import { CERTIFICATE_TYPES, DoctorApi, MAX_CERTIFICATE_BYTES } from '../data/doctor-api';
import { MyApplication } from '../data/doctor-models';

interface Model {
  firstName: string;
  lastName: string;
  phone: string;
  designation: string;
  qualifications: string;
  specializations: string;
  experienceYears: number | null;
  registrationNumber: string;
  council: string;
}

const COUNCILS = [
  'NCISM (National Commission for Indian System of Medicine)',
  'Gujarat Board of Ayurvedic and Unani Systems of Medicine',
  'Maharashtra Council of Indian Medicine',
];

const splitList = (s: string) =>
  s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

function toModel(app: MyApplication | undefined, googleName: string | null): Model {
  const [first = '', ...rest] = (googleName ?? '').replace(/^dr\.?\s+/i, '').split(' ');
  return {
    firstName: app?.firstName ?? first,
    lastName: app?.lastName ?? rest.join(' '),
    phone: app?.phone ?? '',
    designation: app?.designation ?? '',
    qualifications: app?.qualifications?.join(', ') ?? '',
    specializations: app?.specializations?.join(', ') ?? '',
    experienceYears: app?.experienceYears ?? null,
    registrationNumber: app?.registration?.number ?? '',
    council: app?.registration?.council ?? '',
  };
}

/**
 * DOC-1, DOC-2: apply to join as a doctor, then follow the application
 * (pending → approved / rejected with a reason → resubmit). §6.3.
 */
@Component({
  selector: 'app-doctor-register',
  imports: [
    FormField,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    RouterLink,
    ResponsiveImage,
    Skeleton,
    LucideCircleCheck,
    LucideClock,
    LucideFileUp,
    LucideTriangleAlert,
  ],
  template: `
    <div class="page">
      <header class="top">
        <a routerLink="/" class="brand">
          <app-image name="logo-mark" alt="" sizes="48px" class="mark" />
          <span>Ayurveda Clinic</span>
        </a>
        @if (auth.user(); as u) {
          <span class="who">
            {{ u.email }}
            <button matButton type="button" (click)="signOut()">Sign out</button>
          </span>
        }
      </header>

      <main id="main" class="body">
        <div class="intro">
          <p class="eyebrow">For doctors</p>
          <h1>Join the clinic</h1>
          <p class="lead">
            Apply with your registration details. The clinic checks them, usually within two working
            days, and emails you when your workspace is ready.
          </p>
        </div>

        @if (application.isLoading() && !application.hasValue()) {
          <app-skeleton label="Loading your application" [rows]="6" />
        } @else {
          @switch (mode()) {
            @case ('doctor') {
              <section class="status ok" aria-labelledby="st">
                <svg lucideCircleCheck [size]="28" aria-hidden="true"></svg>
                <div class="grid gap-2">
                  <h2 id="st">Your doctor workspace is ready</h2>
                  <p>Complete your profile, clinics and timings, then publish your profile.</p>
                  <a matButton="filled" routerLink="/doctor">Open workspace</a>
                </div>
              </section>
            }
            @case ('approved') {
              <section class="status ok" aria-labelledby="st">
                <svg lucideCircleCheck [size]="28" aria-hidden="true"></svg>
                <div class="grid gap-2">
                  <h2 id="st">You're approved</h2>
                  <p>Open your workspace to set up your profile, clinics and timings.</p>
                  <button
                    matButton="filled"
                    type="button"
                    (click)="openWorkspace()"
                    [disabled]="busy()"
                  >
                    {{ busy() ? 'Opening…' : 'Open workspace' }}
                  </button>
                </div>
              </section>
            }
            @case ('pending') {
              <section class="status" aria-labelledby="st">
                <svg lucideClock [size]="28" aria-hidden="true"></svg>
                <div class="grid gap-2">
                  <h2 id="st">Application received</h2>
                  <p>
                    Sent {{ when(app()?.submittedAt) }}. We'll email
                    <strong>{{ auth.user()?.email }}</strong> once the clinic has reviewed it.
                  </p>
                  <dl class="facts">
                    <dt>Name</dt>
                    <dd>Dr. {{ app()?.firstName }} {{ app()?.lastName }}</dd>
                    <dt>Qualifications</dt>
                    <dd>{{ app()?.qualifications?.join(', ') }}</dd>
                    <dt>Registration</dt>
                    <dd>{{ app()?.registration?.number }} · {{ app()?.registration?.council }}</dd>
                  </dl>
                  <div>
                    <button matButton="outlined" type="button" (click)="edit()">
                      Edit application
                    </button>
                  </div>
                </div>
              </section>
            }
            @case ('rejected') {
              <section class="status warn" aria-labelledby="st">
                <svg lucideTriangleAlert [size]="28" aria-hidden="true"></svg>
                <div class="grid gap-2">
                  <h2 id="st">Your application needs changes</h2>
                  @if (app()?.reviewNote) {
                    <blockquote>{{ app()?.reviewNote }}</blockquote>
                  }
                  <p>Update the details below and send it again.</p>
                  <div>
                    <button matButton="filled" type="button" (click)="edit()">
                      Update and resubmit
                    </button>
                  </div>
                </div>
              </section>
            }
            @case ('form') {
              <form class="card" (submit)="send($event)" novalidate aria-labelledby="form-title">
                <h2 id="form-title">Your details</h2>
                <div class="app-form-grid">
                  <div class="two">
                    <mat-form-field>
                      <mat-label>First name</mat-label>
                      <input matInput [formField]="f.firstName" autocomplete="given-name" />
                      <mat-error>Enter your first name.</mat-error>
                    </mat-form-field>
                    <mat-form-field>
                      <mat-label>Last name</mat-label>
                      <input matInput [formField]="f.lastName" autocomplete="family-name" />
                      <mat-error>Enter your last name.</mat-error>
                    </mat-form-field>
                  </div>
                  <div class="two">
                    <mat-form-field>
                      <mat-label>Mobile number</mat-label>
                      <input matInput type="tel" [formField]="f.phone" autocomplete="tel" />
                      <mat-hint>Only the clinic sees this.</mat-hint>
                      <mat-error>Enter a valid mobile number.</mat-error>
                    </mat-form-field>
                    <mat-form-field>
                      <mat-label>Years of experience</mat-label>
                      <input matInput type="number" [formField]="f.experienceYears" />
                      <mat-error>Whole years, 0 to 70.</mat-error>
                    </mat-form-field>
                  </div>
                  <mat-form-field>
                    <mat-label>Designation</mat-label>
                    <input
                      matInput
                      [formField]="f.designation"
                      placeholder="Ayurveda physician & Panchakarma specialist"
                    />
                    <mat-error>Enter your designation.</mat-error>
                  </mat-form-field>
                  <mat-form-field>
                    <mat-label>Qualifications</mat-label>
                    <input matInput [formField]="f.qualifications" placeholder="BAMS, MD (Ayu)" />
                    <mat-hint>Separate with commas.</mat-hint>
                    <mat-error>Add at least one qualification.</mat-error>
                  </mat-form-field>
                  <mat-form-field>
                    <mat-label>Specialisations (optional)</mat-label>
                    <input
                      matInput
                      [formField]="f.specializations"
                      placeholder="Panchakarma, Skin, Women's health"
                    />
                    <mat-hint>Separate with commas.</mat-hint>
                  </mat-form-field>
                  <div class="two">
                    <mat-form-field>
                      <mat-label>Registration number</mat-label>
                      <input matInput [formField]="f.registrationNumber" />
                      <mat-error>Enter your registration number.</mat-error>
                    </mat-form-field>
                    <mat-form-field>
                      <mat-label>Registered with</mat-label>
                      <input matInput [formField]="f.council" list="councils" />
                      <datalist id="councils">
                        @for (c of councils; track c) {
                          <option [value]="c"></option>
                        }
                      </datalist>
                      <mat-hint>NCISM or your state board.</mat-hint>
                      <mat-error>Enter the council or board.</mat-error>
                    </mat-form-field>
                  </div>

                  <div class="upload" role="group" aria-labelledby="cert-label">
                    <span id="cert-label" class="font-semibold">Registration certificate</span>
                    <div class="flex flex-wrap items-center gap-3">
                      <button
                        matButton="outlined"
                        type="button"
                        (click)="picker.click()"
                        [disabled]="uploading()"
                      >
                        <svg lucideFileUp matButtonIcon [size]="18" aria-hidden="true"></svg>
                        {{
                          uploading()
                            ? 'Uploading…'
                            : certificate()
                              ? 'Replace file'
                              : 'Choose file'
                        }}
                      </button>
                      @if (certificate(); as c) {
                        <span class="file">{{ c.name }}</span>
                      }
                    </div>
                    <input
                      #picker
                      type="file"
                      hidden
                      accept="application/pdf,image/jpeg,image/png,image/webp"
                      (change)="pickCertificate(picker)"
                    />
                    <span class="hint"
                      >PDF or photo, up to 10 MB. Stored privately; only the clinic's admins can
                      open it.</span
                    >
                    @if (certError()) {
                      <span class="text-sm text-error" role="alert">{{ certError() }}</span>
                    }
                  </div>

                  <mat-checkbox [checked]="consent()" (change)="consent.set($event.checked)">
                    I confirm these details are correct and I hold a valid registration.
                  </mat-checkbox>
                </div>

                @if (error()) {
                  <p class="m-0 text-sm text-error" role="alert">{{ error() }}</p>
                }
                <div class="actions">
                  @if (app()) {
                    <button matButton type="button" (click)="editing.set(false)">Cancel</button>
                  }
                  <button
                    matButton="filled"
                    type="submit"
                    [disabled]="f().submitting() || uploading() || !consent()"
                  >
                    {{ f().submitting() ? 'Sending…' : 'Send application' }}
                  </button>
                </div>
              </form>
            }
          }
        }
      </main>
    </div>
  `,
  styles: `
    .page {
      min-height: 100dvh;
      background: var(--mat-sys-surface);
    }
    .top {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem 1rem;
      min-height: 4rem;
      padding: 0.5rem 1rem;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    @media (min-width: 768px) {
      .top {
        padding-inline: 2rem;
      }
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 0.6rem;
      min-height: 44px;
      font-family: var(--app-font-display);
      font-size: 1.25rem;
      font-weight: 600;
      color: var(--app-olive-dark);
      text-decoration: none;
    }
    .mark {
      width: 2.5rem;
      height: 2rem;
      --app-image-fit: contain;
    }
    .who {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      font-size: 0.875rem;
      color: var(--app-ink-soft);
    }
    .body {
      display: grid;
      gap: 1.5rem;
      max-width: 46rem;
      margin-inline: auto;
      padding: 2rem 1rem 4rem;
    }
    .eyebrow {
      margin: 0;
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--app-gold-text);
    }
    h1 {
      margin: 0.25rem 0 0.5rem;
      font-size: clamp(2rem, 5vw, 2.75rem);
      font-style: italic;
    }
    .lead {
      margin: 0;
      max-width: 60ch;
      color: var(--app-ink-soft);
    }
    .card,
    .status {
      padding: 1.5rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
    }
    @media (min-width: 768px) {
      .card,
      .status {
        padding: 2rem;
      }
    }
    .card h2,
    .status h2 {
      margin: 0 0 0.75rem;
      font-size: 1.6rem;
    }
    .status {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 1rem;
      align-items: start;
    }
    .status > svg {
      color: var(--app-gold-text);
    }
    .status.ok > svg {
      color: var(--app-olive);
    }
    .status.warn > svg {
      color: var(--mat-sys-error);
    }
    .status p {
      margin: 0;
    }
    .status h2 {
      margin: 0;
    }
    blockquote {
      margin: 0;
      padding: 0.75rem 1rem;
      border-left: 3px solid var(--mat-sys-error);
      background: var(--app-sand-light);
      border-radius: 0 var(--app-radius-sm) var(--app-radius-sm) 0;
    }
    .facts {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 0.25rem 1rem;
      margin: 0.5rem 0;
    }
    .facts dt {
      color: var(--app-ink-soft);
    }
    .facts dd {
      margin: 0;
    }
    .two {
      display: grid;
      gap: 0 1rem;
    }
    @media (min-width: 640px) {
      .two {
        grid-template-columns: 1fr 1fr;
      }
    }
    .upload {
      display: grid;
      gap: 0.5rem;
      margin: 0.5rem 0 1rem;
    }
    .file {
      font-size: 0.9rem;
      overflow-wrap: anywhere;
    }
    .hint {
      font-size: 0.8rem;
      color: var(--app-ink-soft);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 0.75rem;
      margin-top: 1.5rem;
    }
  `,
})
export class DoctorRegisterPage {
  protected readonly auth = inject(AuthStore);
  private readonly data = inject(FirestoreData);
  private readonly api = inject(DoctorApi);
  private readonly toast = inject(Toast);
  private readonly router = inject(Router);

  protected readonly councils = COUNCILS;
  protected readonly when = formatDateTime;
  protected readonly editing = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly consent = signal(false);
  protected readonly uploading = signal(false);
  protected readonly certError = signal('');
  protected readonly certificate = signal<{ id: string; name: string } | null>(null);

  protected readonly application = resource({
    params: () => this.auth.user()?.uid,
    loader: ({ params }) => this.data.get<MyApplication>(`doctorApplications/${params}`),
  });
  protected readonly app = computed(() => valueOf(this.application));

  protected readonly mode = computed(() => {
    if (this.auth.roles().includes('doctor')) return 'doctor';
    const app = this.app();
    if (!app || this.editing()) return 'form';
    return app.status;
  });

  private readonly model = signal<Model>(toModel(undefined, this.auth.user()?.name ?? null));
  protected readonly f = form(this.model, (p) => {
    required(p.firstName);
    maxLength(p.firstName, 60);
    required(p.lastName);
    maxLength(p.lastName, 60);
    required(p.phone);
    pattern(p.phone, /^[+0-9 ()-]{7,20}$/);
    required(p.designation);
    maxLength(p.designation, 80);
    required(p.qualifications);
    maxLength(p.qualifications, 300);
    maxLength(p.specializations, 400);
    required(p.experienceYears);
    min(p.experienceYears, 0);
    max(p.experienceYears, 70);
    required(p.registrationNumber);
    maxLength(p.registrationNumber, 40);
    required(p.council);
    maxLength(p.council, 80);
  });

  protected edit(): void {
    const app = this.app();
    this.model.set(toModel(app, this.auth.user()?.name ?? null));
    this.certificate.set(
      app?.certificateFileId ? { id: app.certificateFileId, name: 'Certificate on file' } : null,
    );
    this.consent.set(false);
    this.error.set('');
    this.editing.set(true);
  }

  protected async pickCertificate(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.certError.set('');
    if (!CERTIFICATE_TYPES.includes(file.type))
      return this.certError.set('Choose a PDF, JPEG, PNG or WebP file.');
    if (file.size > MAX_CERTIFICATE_BYTES)
      return this.certError.set('That file is larger than 10 MB.');
    this.uploading.set(true);
    try {
      const res = await this.api.uploadCertificate(file);
      this.certificate.set({ id: res.id, name: file.name });
    } catch (err) {
      this.certError.set(errorMessage(err, 'The file could not be uploaded. Please try again.'));
    } finally {
      this.uploading.set(false);
    }
  }

  protected async send(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set('');
    const cert = this.certificate();
    if (!cert) this.certError.set('Upload your registration certificate.');
    await submit(this.f, async () => {
      if (!cert) return;
      const m = this.model();
      try {
        await this.api.submitApplication({
          firstName: m.firstName.trim(),
          lastName: m.lastName.trim(),
          phone: m.phone.trim(),
          designation: m.designation.trim(),
          qualifications: splitList(m.qualifications),
          specializations: splitList(m.specializations),
          experienceYears: Number(m.experienceYears),
          registrationNumber: m.registrationNumber.trim(),
          council: m.council.trim(),
          certificateFileId: cert.id,
        });
        this.editing.set(false);
        this.application.reload();
        this.toast.ok('Application sent. We will email you after review.');
        globalThis.scrollTo?.({ top: 0 });
      } catch (err) {
        const details = err instanceof ApiError ? Object.values(err.details) : [];
        this.error.set(details.length ? details.join(' ') : errorMessage(err, 'Please try again.'));
      }
    });
  }

  /** The doctor claim was added after this session's token was issued: refresh it. */
  protected async openWorkspace(): Promise<void> {
    this.busy.set(true);
    try {
      await this.auth.refreshClaims();
      if (this.auth.roles().includes('doctor')) await this.router.navigateByUrl('/doctor');
      else this.toast.error(new Error('Your access is still being set up. Try again in a minute.'));
    } finally {
      this.busy.set(false);
    }
  }

  protected async signOut(): Promise<void> {
    await this.auth.signOut();
    await this.router.navigateByUrl('/');
  }
}
