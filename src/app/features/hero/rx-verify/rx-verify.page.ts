import { Component, computed, effect, inject, input, resource } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router } from '@angular/router';
import { LucideCircleCheck, LucideCircleX, LucideTriangleAlert } from '@lucide/angular';
import { ApiError, WorkerApi } from '../../../core/api/worker-api';
import { RxVerification, VERIFY_CODE_RE } from '../../../data/clinical/rx';
import { Seo } from '../../../shared/seo/seo';
import { Crumb, PageHeader } from '../ui/page-header';

/**
 * HERO-11: `/rx/:code`, opened from the QR on a printed prescription. Says whether
 * it is genuine and current; never shows clinical content.
 */
@Component({
  selector: 'app-rx-verify-page',
  imports: [
    PageHeader,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    LucideCircleCheck,
    LucideCircleX,
    LucideTriangleAlert,
  ],
  template: `
    <app-page-header
      background="testimonial-bg"
      eyebrow="Prescriptions"
      title="Verify a prescription"
      [crumbs]="crumbs"
    />
    <section class="mx-auto grid max-w-xl gap-6 px-4 py-14">
      <form class="flex flex-wrap items-start gap-3" (submit)="go($event)" novalidate>
        <mat-form-field class="min-w-0 flex-1">
          <mat-label>Code printed on the prescription</mat-label>
          <input
            matInput
            name="code"
            [(ngModel)]="typed"
            placeholder="ABCD-2345"
            maxlength="9"
            autocomplete="off"
            class="uppercase"
          />
        </mat-form-field>
        <button matButton="filled" type="submit" class="mt-2">Check</button>
      </form>

      @if (normalised()) {
        @if (result.isLoading()) {
          <p role="status">Checking {{ normalised() }}…</p>
        } @else if (v(); as r) {
          <div class="card" [class.bad]="!r.valid" role="status">
            <div class="flex items-center gap-3">
              @if (r.valid) {
                <svg lucideCircleCheck [size]="28" class="text-olive" aria-hidden="true"></svg>
                <h2 class="m-0 text-2xl">Genuine prescription</h2>
              } @else {
                <svg lucideTriangleAlert [size]="28" class="warn" aria-hidden="true"></svg>
                <h2 class="m-0 text-2xl">Replaced by a newer version</h2>
              }
            </div>
            @if (!r.valid) {
              <p class="m-0">
                This prescription was issued, but the doctor has since amended it. Ask the patient
                for the latest copy.
              </p>
            }
            <dl>
              <dt>Doctor</dt>
              <dd>
                {{ r.doctorName }}
                @if (r.qualifications) {
                  <br /><span class="text-ink-soft">{{ r.qualifications }}</span>
                }
                @if (r.registration) {
                  <br /><span class="text-ink-soft">{{ r.registration }}</span>
                }
              </dd>
              <dt>Clinic</dt>
              <dd>{{ r.clinicName }}</dd>
              <dt>Issued</dt>
              <dd>{{ date(r.date) }}{{ r.version > 1 ? ' (version ' + r.version + ')' : '' }}</dd>
              <dt>Patient</dt>
              <dd>{{ r.patientInitials || '—' }}</dd>
            </dl>
            <p class="m-0 text-sm text-ink-soft">
              For privacy, medicines and diagnosis are not shown here.
            </p>
          </div>
        } @else {
          <div class="card bad" role="alert">
            <div class="flex items-center gap-3">
              <svg lucideCircleX [size]="28" class="warn" aria-hidden="true"></svg>
              <h2 class="m-0 text-2xl">
                {{ notFound() ? 'No prescription has this code' : 'Could not check right now' }}
              </h2>
            </div>
            <p class="m-0">
              {{
                notFound()
                  ? 'Check the code on the paper (letters and numbers, like ABCD-2345). If it still fails, the prescription may not be genuine.'
                  : 'Please try again in a moment.'
              }}
            </p>
          </div>
        }
      }
    </section>
  `,
  styles: `
    .card {
      display: grid;
      gap: 1rem;
      padding: 1.5rem;
      border: 1px solid var(--app-olive);
      border-radius: var(--app-radius-lg);
      background: #fff;
    }
    .card.bad {
      border-color: var(--mat-sys-error);
    }
    .warn {
      color: var(--mat-sys-error);
    }
    dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 0.5rem 1.25rem;
      margin: 0;
    }
    dt {
      color: var(--app-ink-soft);
    }
    dd {
      margin: 0;
    }
  `,
})
export class RxVerifyPage {
  /** Route param (optional: `/rx` shows just the form). */
  readonly code = input<string>();

  private readonly api = inject(WorkerApi);
  private readonly router = inject(Router);
  protected readonly crumbs: Crumb[] = [
    { label: 'Home', link: '/' },
    { label: 'Verify prescription' },
  ];

  protected typed = '';
  protected readonly normalised = computed(() => normalise(this.code() ?? ''));

  protected readonly result = resource({
    params: () => (VERIFY_CODE_RE.test(this.normalised()) ? this.normalised() : undefined),
    loader: ({ params }) => this.api.get<RxVerification>(`/rx/verify/${params}`),
  });
  protected readonly v = computed(() => (this.result.hasValue() ? this.result.value() : undefined));
  protected readonly notFound = computed(() => {
    const err = this.result.error();
    return (
      !VERIFY_CODE_RE.test(this.normalised()) || (err instanceof ApiError && err.status === 404)
    );
  });

  constructor() {
    const seo = inject(Seo);
    seo.set({
      title: 'Verify a prescription',
      description: 'Check that a printed prescription from the clinic is genuine and current.',
      path: '/rx',
      noindex: true,
    });
    effect(() => {
      if (this.normalised()) this.typed = this.normalised();
    });
  }

  protected go(event: Event): void {
    event.preventDefault();
    const code = normalise(this.typed);
    if (code) void this.router.navigate(['/rx', code]);
  }

  protected date(iso: string): string {
    return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }
}

/** "abcd2345" / "ABCD 2345" → "ABCD-2345". */
function normalise(raw: string): string {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4)}` : raw.trim().toUpperCase();
}
