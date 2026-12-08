import { Component, effect, inject, resource, signal } from '@angular/core';
import {
  FormField,
  email,
  form,
  maxLength,
  pattern,
  required,
  submit,
} from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { LegacyDoctorDoc, SiteSettings } from '../../../data/models';
import { Skeleton } from '../../../shared/ui/skeleton';
import { SITE_DEFAULTS } from '../../../data/site-content';
import { AdminData } from '../../../data/admin-data';
import { PortalPage } from '../../../shared/ui/portal-page';
import { doctorName } from '../../../shared/ui/format';
import { Toast } from '../../../shared/ui/toast';

interface SettingsModel {
  heroTitle: string;
  heroSubtitle: string;
  featuredDoctorId: string;
  phone: string;
  whatsapp: string;
  email: string;
  reviewUrl: string;
  instagram: string;
  facebook: string;
  youtube: string;
  linkedin: string;
  announcementText: string;
  announcementActive: boolean;
}

const toModel = (s?: SiteSettings): SettingsModel => ({
  heroTitle: s?.heroTitle ?? '',
  heroSubtitle: s?.heroSubtitle ?? '',
  featuredDoctorId: s?.featuredDoctorId ?? '',
  phone: s?.phone ?? '',
  whatsapp: s?.whatsapp ?? '',
  email: s?.email ?? '',
  reviewUrl: s?.reviewUrl ?? '',
  instagram: s?.socials?.instagram ?? '',
  facebook: s?.socials?.facebook ?? '',
  youtube: s?.socials?.youtube ?? '',
  linkedin: s?.socials?.linkedin ?? '',
  announcementText: s?.announcement?.text ?? '',
  announcementActive: s?.announcement?.active ?? false,
});

const URL_RE = /^$|^https:\/\/\S+$/;

/** ADM-9: `settings/site`. Empty fields fall back to the website defaults (shown as placeholders). */
@Component({
  selector: 'app-admin-settings',
  imports: [
    PortalPage,
    FormField,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    Skeleton,
  ],
  template: `
    <app-portal-page
      title="Site settings"
      description="Home page text, contact details and the announcement banner. Leave a field empty to use the default shown in grey."
    >
      @if (loaded.isLoading()) {
        <app-skeleton label="Loading settings" [rows]="6" />
      } @else {
        <form (submit)="save($event)" novalidate class="grid gap-6">
          <fieldset>
            <legend>Home page</legend>
            <mat-form-field>
              <mat-label>Headline</mat-label>
              <input matInput [formField]="f.heroTitle" [placeholder]="defaults.heroTitle" />
              <mat-error>At most 120 characters.</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Introduction</mat-label>
              <textarea
                matInput
                rows="3"
                [formField]="f.heroSubtitle"
                [placeholder]="defaults.heroSubtitle"
              ></textarea>
              <mat-error>At most 300 characters.</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Featured doctor</mat-label>
              <mat-select [formField]="f.featuredDoctorId">
                <mat-option value="">First active doctor</mat-option>
                @for (d of doctors(); track d.id) {
                  <mat-option [value]="d.id">{{ name(d) }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </fieldset>

          <fieldset>
            <legend>Contact</legend>
            <div class="grid gap-x-4 sm:grid-cols-2">
              <mat-form-field>
                <mat-label>Phone</mat-label>
                <input matInput type="tel" [formField]="f.phone" [placeholder]="defaults.phone" />
                <mat-error>Enter a valid phone number.</mat-error>
              </mat-form-field>
              <mat-form-field>
                <mat-label>WhatsApp number</mat-label>
                <input
                  matInput
                  type="tel"
                  [formField]="f.whatsapp"
                  [placeholder]="defaults.whatsapp"
                />
                <mat-hint>With country code, e.g. 919974667545</mat-hint>
                <mat-error>Digits only, with country code.</mat-error>
              </mat-form-field>
            </div>
            <mat-form-field>
              <mat-label>Public email (optional)</mat-label>
              <input matInput type="email" [formField]="f.email" />
              <mat-error>Enter a valid email address.</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Google review link (optional)</mat-label>
              <input matInput type="url" inputmode="url" [formField]="f.reviewUrl" />
              <mat-hint
                >Shown after feedback on online consultations, and for clinics without their own
                link.</mat-hint
              >
              <mat-error>Paste the full link, starting with https://</mat-error>
            </mat-form-field>
          </fieldset>

          <fieldset>
            <legend>Social links</legend>
            <div class="grid gap-x-4 sm:grid-cols-2">
              <mat-form-field>
                <mat-label>Instagram</mat-label>
                <input
                  matInput
                  type="url"
                  [formField]="f.instagram"
                  [placeholder]="defaults.socials.instagram"
                />
                <mat-error>Must start with https://</mat-error>
              </mat-form-field>
              <mat-form-field>
                <mat-label>LinkedIn</mat-label>
                <input
                  matInput
                  type="url"
                  [formField]="f.linkedin"
                  [placeholder]="defaults.socials.linkedin"
                />
                <mat-error>Must start with https://</mat-error>
              </mat-form-field>
              <mat-form-field>
                <mat-label>Facebook</mat-label>
                <input matInput type="url" [formField]="f.facebook" />
                <mat-error>Must start with https://</mat-error>
              </mat-form-field>
              <mat-form-field>
                <mat-label>YouTube</mat-label>
                <input matInput type="url" [formField]="f.youtube" />
                <mat-error>Must start with https://</mat-error>
              </mat-form-field>
            </div>
          </fieldset>

          <fieldset>
            <legend>Announcement banner</legend>
            <mat-form-field>
              <mat-label>Message</mat-label>
              <input
                matInput
                [formField]="f.announcementText"
                placeholder="Clinic closed on 14 Jan for Makar Sankranti"
              />
              <mat-error>At most 160 characters.</mat-error>
            </mat-form-field>
            <mat-slide-toggle [formField]="f.announcementActive"
              >Show the banner on every page</mat-slide-toggle
            >
          </fieldset>

          @if (error()) {
            <p class="m-0 text-sm text-error" role="alert">{{ error() }}</p>
          }
          <div class="flex flex-wrap items-center gap-3">
            <button matButton="filled" type="submit" [disabled]="f().submitting()">
              {{ f().submitting() ? 'Saving…' : 'Save settings' }}
            </button>
            <span class="text-sm text-ink-soft"
              >Changes reach the website at its next rebuild.</span
            >
          </div>
        </form>
      }
    </app-portal-page>
  `,
  styles: `
    fieldset {
      display: grid;
      gap: 0.25rem;
      margin: 0;
      padding: 1.25rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
    }
    /* Float takes the legend off the border so it sits inside the card like a heading
       (as a grid child); the fieldset still names the group for screen readers. */
    legend {
      float: left;
      width: 100%;
      margin: 0 0 0.75rem;
      padding: 0;
      font-family: var(--app-font-display);
      font-size: 1.5rem;
      font-weight: 600;
      line-height: 1.2;
      color: var(--app-olive-dark);
    }
  `,
})
export class AdminSettingsPage {
  private readonly data = inject(AdminData);
  private readonly toast = inject(Toast);
  protected readonly defaults = SITE_DEFAULTS;
  protected readonly name = doctorName;
  protected readonly error = signal('');
  protected readonly doctors = signal<LegacyDoctorDoc[]>([]);

  private readonly model = signal<SettingsModel>(toModel());
  protected readonly f = form(this.model, (p) => {
    maxLength(p.heroTitle, 120);
    maxLength(p.heroSubtitle, 300);
    pattern(p.phone, /^$|^[+0-9 ()-]{7,20}$/);
    pattern(p.whatsapp, /^$|^\d{10,15}$/);
    email(p.email);
    pattern(p.reviewUrl, URL_RE);
    maxLength(p.reviewUrl, 500);
    for (const s of [p.instagram, p.facebook, p.youtube, p.linkedin]) pattern(s, URL_RE);
    maxLength(p.announcementText, 160);
    required(p.announcementText, { when: ({ valueOf }) => valueOf(p.announcementActive) });
  });

  protected readonly loaded = resource({
    loader: async () => {
      const [settings, doctors] = await Promise.all([
        this.data.get<SiteSettings>('settings/site'),
        this.data.cachedList<LegacyDoctorDoc>('doctors'),
      ]);
      return { settings, doctors };
    },
  });

  constructor() {
    effect(() => {
      const v = this.loaded.value();
      if (!v) return;
      this.model.set(toModel(v.settings));
      this.doctors.set(v.doctors.filter((d) => d.status));
    });
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set('');
    await submit(this.f, async () => {
      const m = this.model();
      const t = (s: string) => s.trim() || null;
      try {
        await this.data.merge('settings/site', {
          heroTitle: t(m.heroTitle),
          heroSubtitle: t(m.heroSubtitle),
          featuredDoctorId: m.featuredDoctorId || null,
          phone: t(m.phone),
          whatsapp: t(m.whatsapp),
          email: t(m.email),
          reviewUrl: t(m.reviewUrl),
          socials: {
            instagram: t(m.instagram),
            facebook: t(m.facebook),
            youtube: t(m.youtube),
            linkedin: t(m.linkedin),
          },
          announcement: { text: m.announcementText.trim(), active: m.announcementActive },
        });
        this.toast.ok('Settings saved.');
      } catch {
        this.error.set('Settings could not be saved. Please try again.');
      }
    });
  }
}
