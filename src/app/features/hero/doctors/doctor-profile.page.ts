import { Component, computed, effect, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import {
  LucideAward,
  LucideCalendarCheck,
  LucideGraduationCap,
  LucideLanguages,
  LucideUsers,
} from '@lucide/angular';
import { doctorDisplayName, doctorSlug } from '../../../data/models';
import { slugOf } from '../../../data/slug';
import { cloudinaryUrl } from '../../../shared/media/cloudinary';
import { Seo } from '../../../shared/seo/seo';
import { EmptyState } from '../../../shared/ui/empty-state';
import { ResponsiveImage } from '../../../shared/ui/responsive-image';
import { SectionHeading } from '../../../shared/ui/section-heading';
import { Skeleton } from '../../../shared/ui/skeleton';
import {
  HeroData,
  doctorBio,
  doctorFocus,
  doctorLocalPhoto,
  offersTreatment,
} from '../data/hero-data';
import { breadcrumbLd, excerpt, physicianLd } from '../data/structured-data';
import { ClinicCard } from '../ui/clinic-card';
import { ContactForm } from '../ui/contact-form';
import { Crumb } from '../ui/page-header';

/** `/doctors/:slug` (HERO-3), with "Ask the doctor" (HERO-7). */
@Component({
  selector: 'app-doctor-profile-page',
  imports: [
    MatButtonModule,
    RouterLink,
    LucideAward,
    LucideCalendarCheck,
    LucideGraduationCap,
    LucideLanguages,
    LucideUsers,
    EmptyState,
    ResponsiveImage,
    SectionHeading,
    Skeleton,
    ClinicCard,
    ContactForm,
  ],
  template: `
    @if (doctors.isLoading()) {
      <div class="mx-auto max-w-6xl px-4 py-16">
        <app-skeleton [rows]="5" label="Loading profile" />
      </div>
    } @else if (doctor(); as d) {
      <section class="border-b border-outline-variant bg-sand-light/50">
        <div
          class="mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-[320px_1fr] md:items-center md:py-16"
        >
          <div class="mx-auto w-full max-w-xs overflow-hidden rounded-lg shadow-soft-lg">
            @if (localPhoto(); as p) {
              <app-image
                [name]="p"
                [alt]="name()"
                [priority]="true"
                sizes="320px"
                class="aspect-[4/5]"
              />
            } @else if (d.photoUrl) {
              <img
                [src]="photo()"
                [alt]="name()"
                width="320"
                height="400"
                class="aspect-[4/5] w-full object-cover"
                fetchpriority="high"
              />
            } @else {
              <span
                class="grid aspect-[4/5] place-items-center bg-white font-display text-7xl text-olive"
                aria-hidden="true"
              >
                {{ d.firstName[0] }}{{ d.lastName[0] }}
              </span>
            }
          </div>
          <div class="grid gap-4">
            <nav aria-label="Breadcrumb" class="text-sm text-ink-soft">
              <a routerLink="/" class="inline-flex min-h-6 items-center text-ink-soft">Home</a> /
              <a routerLink="/doctors" class="inline-flex min-h-6 items-center text-ink-soft"
                >Doctors</a
              >
              /
              <span aria-current="page" class="font-semibold text-ink">{{ name() }}</span>
            </nav>
            <h1 class="m-0 text-4xl italic md:text-5xl enter-fade-up">{{ name() }}</h1>
            @if (d.designation) {
              <p class="m-0 text-xl text-ink-soft">{{ d.designation }}</p>
            }
            <ul class="m-0 flex list-none flex-wrap gap-x-6 gap-y-2 p-0 text-sm font-bold text-ink">
              @if (d.experienceYears) {
                <li class="fact">
                  <svg lucideAward [size]="18" aria-hidden="true"></svg>{{ d.experienceYears }}+
                  years experience
                </li>
              }
              @if (d.patientsTreated) {
                <li class="fact">
                  <svg lucideUsers [size]="18" aria-hidden="true"></svg
                  >{{ d.patientsTreated.toLocaleString('en-IN') }}+ patients
                </li>
              }
              @if (d.languages?.length) {
                <li class="fact">
                  <svg lucideLanguages [size]="18" aria-hidden="true"></svg
                  >{{ d.languages!.join(', ') }}
                </li>
              }
            </ul>
            <div class="flex flex-wrap gap-3 pt-2">
              <a matButton="filled" routerLink="/patient/book" [queryParams]="{ doctor: d.id }">
                <svg lucideCalendarCheck matButtonIcon [size]="18" aria-hidden="true"></svg>Book
                with {{ d.firstName }}
              </a>
              <a matButton="outlined" routerLink="." fragment="ask">Ask a question</a>
            </div>
          </div>
        </div>
      </section>

      <div class="mx-auto grid max-w-6xl gap-12 px-4 py-14 md:grid-cols-[1.4fr_1fr]">
        <div class="grid content-start gap-6">
          <h2 class="m-0 text-3xl italic">About</h2>
          @if (bio()) {
            <p class="m-0 text-lg leading-relaxed">{{ bio() }}</p>
          }
          @if (d.specializations?.length || focus().length) {
            <div>
              <h3 class="m-0 mb-3 text-xl">Areas of focus</h3>
              <ul class="m-0 flex list-none flex-wrap gap-2 p-0">
                @for (f of focus(); track f.label) {
                  <li class="chip">{{ f.label }}</li>
                }
                @for (s of d.specializations; track s) {
                  <li class="chip">{{ s }}</li>
                }
              </ul>
            </div>
          }
        </div>
        <aside
          class="grid content-start gap-4 rounded-lg bg-white p-6 shadow-soft"
          aria-label="Credentials"
        >
          <h2 class="m-0 flex items-center gap-2 text-2xl">
            <svg lucideGraduationCap [size]="22" class="text-olive" aria-hidden="true"></svg
            >Credentials
          </h2>
          <ul class="m-0 grid list-none gap-2 p-0">
            @if (d.designation) {
              <li>{{ d.designation }}</li>
            }
            @for (q of d.qualifications; track q) {
              <li>{{ q }}</li>
            }
          </ul>
          @if (d.registration) {
            <p class="m-0 text-sm text-ink-soft">
              Reg. no. {{ d.registration.number }} · {{ d.registration.council }}
            </p>
          }
        </aside>
      </div>

      @if (treatmentGroups().length) {
        <section class="bg-sand-light/50 py-14" aria-labelledby="doc-treatments-title">
          <div class="mx-auto max-w-6xl px-4">
            <app-section-heading title="Treatments offered" headingId="doc-treatments-title" />
            <div class="grid gap-6 md:grid-cols-2">
              @for (g of treatmentGroups(); track g.slug) {
                <div class="rounded-lg bg-white p-6 shadow-soft">
                  <h3 class="m-0 text-xl">
                    <a
                      [routerLink]="['/treatments', g.slug]"
                      class="inline-flex min-h-11 items-center text-ink"
                      >{{ g.name }}</a
                    >
                  </h3>
                  <ul class="m-0 mt-3 flex list-none flex-wrap gap-2 p-0">
                    @for (t of g.items; track t.id) {
                      <li>
                        <a [routerLink]="['/treatments', g.slug, slugOf(t)]" class="chip">{{
                          t.name
                        }}</a>
                      </li>
                    }
                  </ul>
                </div>
              }
            </div>
          </div>
        </section>
      }

      @if (clinics().length) {
        <section class="mx-auto max-w-6xl px-4 py-14" aria-labelledby="doc-clinics-title">
          <app-section-heading title="Where to consult" headingId="doc-clinics-title" />
          <ul class="m-0 grid list-none gap-6 p-0 md:grid-cols-3">
            @for (c of clinics(); track c.id) {
              <li><app-clinic-card [clinic]="c" /></li>
            }
          </ul>
        </section>
      }

      <section id="ask" class="scroll-mt-24 bg-sand-light/50 py-14" aria-labelledby="ask-title">
        <div class="mx-auto max-w-3xl px-4">
          <app-section-heading
            eyebrow="Ask the doctor"
            [title]="'Ask ' + name()"
            headingId="ask-title"
            subtitle="For general questions. For a diagnosis, please book a consultation."
          />
          <div class="rounded-lg bg-white p-6 shadow-soft md:p-8">
            <app-contact-form [doctorId]="d.id" [doctorName]="name()" />
          </div>
        </div>
      </section>
    } @else {
      <div class="mx-auto max-w-6xl px-4 py-20">
        <app-empty-state page title="Doctor not found" message="This profile may have moved.">
          <a matButton="outlined" routerLink="/doctors">See all doctors</a>
        </app-empty-state>
      </div>
    }
  `,
  styles: `
    .fact {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
    }
    .fact svg {
      color: var(--app-olive);
    }
    .chip {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding: 0 1rem;
      border-radius: 999px;
      border: 1px solid var(--mat-sys-outline-variant);
      background: #fff;
      color: var(--app-ink);
      font-size: 0.9rem;
      font-weight: 600;
      text-decoration: none;
    }
    a.chip:hover {
      border-color: var(--app-olive);
    }
  `,
})
export class DoctorProfilePage {
  readonly slug = input.required<string>();

  private readonly data = inject(HeroData);
  private readonly router = inject(Router);
  protected readonly doctors = this.data.doctors();
  private readonly allClinics = this.data.clinics();
  private readonly categories = this.data.categories();
  private readonly treatments = this.data.treatments();
  protected readonly slugOf = slugOf;

  protected readonly doctor = computed(() =>
    (this.doctors.value() ?? []).find((d) => doctorSlug(d) === this.slug()),
  );
  protected readonly name = computed(() =>
    this.doctor() ? doctorDisplayName(this.doctor()!) : '',
  );
  protected readonly bio = computed(() => (this.doctor() ? doctorBio(this.doctor()!) : undefined));
  protected readonly focus = computed(() => (this.doctor() ? doctorFocus(this.doctor()!) : []));
  protected readonly localPhoto = computed(() =>
    this.doctor() ? doctorLocalPhoto(this.doctor()!) : undefined,
  );
  protected readonly photo = computed(() => cloudinaryUrl(this.doctor()?.photoUrl, 640));
  protected readonly clinics = computed(() => {
    const ids = this.doctor()?.clinicIds ?? [];
    return (this.allClinics.value() ?? []).filter((c) => ids.includes(c.id));
  });
  protected readonly treatmentGroups = computed(() => {
    const d = this.doctor();
    if (!d) return [];
    const offered = (this.treatments.value() ?? []).filter((t) => offersTreatment(d, t.id));
    return (this.categories.value() ?? [])
      .map((c) => ({
        name: c.name,
        slug: slugOf(c),
        items: offered.filter((t) => t.categoryId === c.id),
      }))
      .filter((g) => g.items.length);
  });

  constructor() {
    const seo = inject(Seo);
    effect(() => {
      const d = this.doctor();
      const path = `/doctors/${this.slug()}`;
      if (!d) {
        const renamed = (this.doctors.value() ?? []).find((x) =>
          x.previousSlugs?.includes(this.slug()),
        );
        if (renamed) {
          void this.router.navigate(['/doctors', doctorSlug(renamed)], { replaceUrl: true });
          return;
        }
        if (!this.doctors.isLoading()) {
          seo.set({
            title: 'Doctor not found',
            description: 'This doctor profile could not be found.',
            path,
            noindex: true,
          });
        }
        return;
      }
      const abs = (p: string) => seo.absolute(p);
      const crumbs: Crumb[] = [
        { label: 'Home', link: '/' },
        { label: 'Doctors', link: '/doctors' },
        { label: this.name(), link: path },
      ];
      seo.set({
        title: `${this.name()}${d.designation ? ', ' + d.designation : ''} · Ayurvedic doctor in Rajkot`,
        description: excerpt(
          this.bio() ?? `${this.name()}, Ayurvedic doctor in Rajkot. Book a consultation.`,
        ),
        path,
        type: 'profile',
        image: d.photoUrl ?? (this.localPhoto() ? '/images/doctor-585.webp' : undefined),
        jsonLd: [
          breadcrumbLd(crumbs, abs),
          physicianLd(d, this.allClinics.value() ?? [], this.data.settings(), abs, this.bio()),
        ],
      });
    });
  }
}
