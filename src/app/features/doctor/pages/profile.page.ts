import { valueOf } from '../../../shared/resource-value';
import { Component, computed, effect, inject, signal } from '@angular/core';
import {
  FormField,
  form,
  max,
  maxLength,
  min,
  minLength,
  pattern,
  required,
  submit,
} from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { LucideCircleCheck, LucideCircle, LucideExternalLink } from '@lucide/angular';
import { FirestoreData } from '../../../data/firestore-data';
import { DoctorProfile, doctorSlug } from '../../../data/models';
import { slugify } from '../../../data/slug';
import { ImageField } from '../../../shared/ui/image-field';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Toast } from '../../../shared/ui/toast';
import { DoctorWorkspace } from '../data/workspace';
import { WorkspaceGate } from '../ui/workspace-gate';

interface Model {
  firstName: string;
  lastName: string;
  designation: string;
  qualifications: string;
  specializations: string;
  languages: string;
  experienceYears: number | null;
  patientsTreated: number | null;
  bio: string;
  slug: string;
}

const join = (xs?: string[]) => (xs ?? []).join(', ');
const split = (s: string) => [
  ...new Set(
    s
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
  ),
];

const toModel = (p?: DoctorProfile | null): Model => ({
  firstName: p?.firstName ?? '',
  lastName: p?.lastName ?? '',
  designation: p?.designation ?? '',
  qualifications: join(p?.qualifications),
  specializations: join(p?.specializations),
  languages: join(p?.languages),
  experienceYears: p?.experienceYears ?? null,
  patientsTreated: p?.patientsTreated ?? null,
  bio: p?.bio ?? '',
  slug: p ? doctorSlug(p) : '',
});

/** DOC-3: public profile editor and publish switch. */
@Component({
  selector: 'app-doctor-profile',
  imports: [
    PortalPage,
    WorkspaceGate,
    FormField,
    ImageField,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSlideToggleModule,
    LucideCircleCheck,
    LucideCircle,
    LucideExternalLink,
  ],
  template: `
    <app-portal-page
      title="Profile"
      description="What patients see on your page. Your mobile number and registration details stay private."
    >
      <app-workspace-gate>
        <section class="panel publish" aria-labelledby="pub">
          <div class="grid gap-2">
            <h2 id="pub" class="m-0 text-2xl">
              {{ profile()?.published === false ? 'Not on the website yet' : 'On the website' }}
            </h2>
            <ul class="checks" aria-label="Before publishing">
              @for (c of checks(); track c.label) {
                <li [class.done]="c.done">
                  @if (c.done) {
                    <svg lucideCircleCheck [size]="18" aria-hidden="true"></svg>
                  } @else {
                    <svg lucideCircle [size]="18" aria-hidden="true"></svg>
                  }
                  {{ c.label }}<span class="sr-only">{{ c.done ? ' (done)' : ' (to do)' }}</span>
                </li>
              }
            </ul>
          </div>
          <div class="grid justify-items-start gap-3">
            <mat-slide-toggle
              [checked]="profile()?.published !== false"
              [disabled]="publishing() || (!ready() && profile()?.published === false)"
              (change)="setPublished($event.checked)"
              >Show my profile on the website</mat-slide-toggle
            >
            @if (profile()?.published !== false) {
              <a matButton [href]="'/doctors/' + savedSlug()" target="_blank" rel="noopener">
                <svg lucideExternalLink matButtonIcon [size]="16" aria-hidden="true"></svg>View
                public page
              </a>
            }
          </div>
        </section>

        <form class="panel" (submit)="save($event)" novalidate aria-labelledby="det">
          <h2 id="det" class="m-0 mb-2 text-2xl">Details</h2>
          <div class="app-form-grid">
            <app-image-field label="Photo" target="doctor-profile" [(url)]="photo" />
            <div class="two">
              <mat-form-field>
                <mat-label>First name</mat-label>
                <input matInput [formField]="f.firstName" />
                <mat-error>Required.</mat-error>
              </mat-form-field>
              <mat-form-field>
                <mat-label>Last name</mat-label>
                <input matInput [formField]="f.lastName" />
                <mat-error>Required.</mat-error>
              </mat-form-field>
            </div>
            <mat-form-field>
              <mat-label>Designation</mat-label>
              <input matInput [formField]="f.designation" />
              <mat-error>Required (up to 80 characters).</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Qualifications</mat-label>
              <input matInput [formField]="f.qualifications" placeholder="BAMS, MD (Ayu)" />
              <mat-hint>Separate with commas.</mat-hint>
              <mat-error>Add at least one.</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Specialisations</mat-label>
              <input matInput [formField]="f.specializations" />
              <mat-hint>Separate with commas.</mat-hint>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Languages you consult in</mat-label>
              <input matInput [formField]="f.languages" placeholder="Gujarati, Hindi, English" />
              <mat-hint>Separate with commas.</mat-hint>
            </mat-form-field>
            <div class="two">
              <mat-form-field>
                <mat-label>Years of experience</mat-label>
                <input matInput type="number" [formField]="f.experienceYears" />
                <mat-error>Whole years, 0 to 70.</mat-error>
              </mat-form-field>
              <mat-form-field>
                <mat-label>Patients treated (optional)</mat-label>
                <input matInput type="number" [formField]="f.patientsTreated" />
                <mat-error>A number from 0.</mat-error>
              </mat-form-field>
            </div>
            <mat-form-field>
              <mat-label>About you</mat-label>
              <textarea matInput rows="8" [formField]="f.bio"></textarea>
              <mat-hint>Your approach and experience, in your own words.</mat-hint>
              <mat-hint align="end">{{ f.bio().value().length }} / 3000</mat-hint>
              <mat-error>Write at least 80 characters (up to 3000).</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Web address</mat-label>
              <input matInput [formField]="f.slug" />
              <mat-hint
                >/doctors/{{ f.slug().value() || 'your-name' }} · old links keep working</mat-hint
              >
              <mat-error>Lowercase letters, numbers and hyphens.</mat-error>
            </mat-form-field>
          </div>
          @if (error()) {
            <p class="m-0 text-sm text-error" role="alert">{{ error() }}</p>
          }
          <div class="actions">
            <span class="text-sm text-ink-soft">Changes reach the website at its next update.</span>
            <button matButton="filled" type="submit" [disabled]="f().submitting()">
              {{ f().submitting() ? 'Saving…' : 'Save profile' }}
            </button>
          </div>
        </form>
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
    .publish {
      grid-template-columns: 1fr;
    }
    @media (min-width: 768px) {
      .publish {
        grid-template-columns: 1fr auto;
        align-items: start;
      }
    }
    .checks {
      display: grid;
      gap: 0.35rem;
      margin: 0;
      padding: 0;
      list-style: none;
      color: var(--app-ink-soft);
    }
    .checks li {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .checks li.done {
      color: var(--app-ink);
    }
    .checks li.done svg {
      color: var(--app-olive);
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
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 0.75rem 1rem;
    }
  `,
})
export class DoctorProfilePage {
  private readonly ws = inject(DoctorWorkspace);
  private readonly data = inject(FirestoreData);
  private readonly toast = inject(Toast);

  protected readonly profile = computed(() => valueOf(this.ws.profile));
  protected readonly savedSlug = computed(() => {
    const p = this.profile();
    return p ? doctorSlug(p) : '';
  });
  protected readonly photo = signal<string | null>(null);
  protected readonly error = signal('');
  protected readonly publishing = signal(false);

  private readonly model = signal<Model>(toModel());
  protected readonly f = form(this.model, (p) => {
    required(p.firstName);
    maxLength(p.firstName, 60);
    required(p.lastName);
    maxLength(p.lastName, 60);
    required(p.designation);
    maxLength(p.designation, 80);
    required(p.qualifications);
    maxLength(p.qualifications, 300);
    maxLength(p.specializations, 400);
    maxLength(p.languages, 200);
    required(p.experienceYears);
    min(p.experienceYears, 0);
    max(p.experienceYears, 70);
    min(p.patientsTreated, 0);
    required(p.bio);
    minLength(p.bio, 80);
    maxLength(p.bio, 3000);
    required(p.slug);
    pattern(p.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    maxLength(p.slug, 80);
  });

  /** What a patient needs before the profile is worth showing. */
  protected readonly checks = computed(() => {
    const p = this.profile();
    return [
      { label: 'Photo added', done: !!p?.photoUrl },
      { label: 'About you written', done: (p?.bio?.length ?? 0) >= 80 },
      { label: 'At least one clinic chosen (Practice)', done: (p?.clinicIds.length ?? 0) > 0 },
      { label: 'Treatments chosen (Practice)', done: (p?.treatmentIds?.length ?? 0) > 0 },
    ];
  });
  protected readonly ready = computed(() => this.checks().every((c) => c.done));

  constructor() {
    effect(() => {
      const p = this.profile();
      if (!p) return;
      this.model.set(toModel(p));
      this.photo.set(p.photoUrl ?? null);
    });
  }

  protected async setPublished(published: boolean): Promise<void> {
    this.publishing.set(true);
    try {
      await this.ws.updateProfile({ published });
      this.toast.ok(published ? 'Your profile is on the website.' : 'Your profile is hidden.');
    } catch (err) {
      this.toast.error(err);
    } finally {
      this.publishing.set(false);
    }
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set('');
    const m0 = this.model();
    if (m0.slug) this.model.set({ ...m0, slug: slugify(m0.slug) });
    await submit(this.f, async () => {
      const m = this.model();
      const p = this.profile()!;
      const old = doctorSlug(p);
      if (m.slug !== old) {
        const taken = await this.data.list<{ id: string }>('doctors', {
          where: [['slug', '==', m.slug]],
          limit: 2,
        });
        if (taken.some((d) => d.id !== p.id)) {
          this.error.set('That web address is used by another doctor. Choose another.');
          return;
        }
      }
      const previous = new Set(p.previousSlugs ?? []);
      if (m.slug !== old && old) previous.add(old);
      previous.delete(m.slug);
      try {
        await this.ws.updateProfile({
          firstName: m.firstName.trim(),
          lastName: m.lastName.trim(),
          designation: m.designation.trim(),
          qualifications: split(m.qualifications),
          specializations: split(m.specializations),
          languages: split(m.languages),
          experienceYears: Number(m.experienceYears),
          patientsTreated: m.patientsTreated === null ? null : Number(m.patientsTreated),
          bio: m.bio.trim(),
          slug: m.slug,
          previousSlugs: [...previous],
          photoUrl: this.photo(),
        });
        this.toast.ok('Profile saved.');
      } catch {
        this.error.set('Your profile could not be saved. Please try again.');
      }
    });
  }
}
