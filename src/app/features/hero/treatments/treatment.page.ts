import { Component, computed, effect, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { slugOf } from '../../../data/slug';
import { cloudinarySrcset, cloudinaryUrl } from '../../../shared/media/cloudinary';
import { Seo } from '../../../shared/seo/seo';
import { EmptyState } from '../../../shared/ui/empty-state';
import { SectionHeading } from '../../../shared/ui/section-heading';
import { Skeleton } from '../../../shared/ui/skeleton';
import { HeroData, findBySlug, offersTreatment } from '../data/hero-data';
import { breadcrumbLd, excerpt, procedureLd } from '../data/structured-data';
import { CatalogueCard } from '../ui/catalogue-card';
import { DoctorCard } from '../ui/doctor-card';
import { Crumb, PageHeader } from '../ui/page-header';
import { PageCta } from '../ui/page-cta';

/** `/treatments/:category/:treatment` (HERO-2). */
@Component({
  selector: 'app-treatment-page',
  imports: [
    MatButtonModule,
    RouterLink,
    EmptyState,
    SectionHeading,
    Skeleton,
    CatalogueCard,
    DoctorCard,
    PageHeader,
    PageCta,
  ],
  template: `
    @if (treatments.isLoading() || categories.isLoading()) {
      <div class="mx-auto max-w-6xl px-4 py-16">
        <app-skeleton [rows]="4" label="Loading treatment" />
      </div>
    } @else if (currentTreatment(); as t) {
      <app-page-header
        background="treatments-bg"
        [eyebrow]="currentCategory()?.name"
        [title]="t.name"
        [crumbs]="crumbs()"
      />
      <article
        class="mx-auto grid max-w-6xl gap-10 px-4 py-14 md:grid-cols-[1.2fr_1fr] md:items-start"
      >
        <div class="grid gap-6">
          <p class="m-0 text-xl leading-relaxed">{{ t.details }}</p>
          @if (currentCategory(); as c) {
            <p class="m-0 text-ink-soft">
              Part of
              <a [routerLink]="['/treatments', category()]" class="font-bold text-olive-dark">{{
                c.name
              }}</a>:
              {{ c.details }}
            </p>
          }
          <p
            class="m-0 rounded-md border-l-4 border-gold bg-sand-light/60 p-4 text-sm text-ink-soft"
          >
            Every plan starts with a consultation. The doctor decides whether this therapy suits
            you, and how many sessions you need, after assessing your Prakriti and condition.
          </p>
          <div class="flex flex-wrap gap-3">
            <a matButton="filled" routerLink="/patient">Book a consultation</a>
          </div>
        </div>
        @if (t.imageUrl) {
          <img
            [src]="img(t.imageUrl, 720)"
            [attr.srcset]="srcset(t.imageUrl)"
            sizes="(min-width: 768px) 460px, 92vw"
            [alt]="t.name"
            width="720"
            height="540"
            class="h-auto w-full rounded-lg bg-white object-contain p-6 shadow-soft"
            fetchpriority="high"
          />
        }
      </article>
      @if (doctors().length) {
        <section class="bg-sand-light/50 py-14" aria-labelledby="t-doctors-title">
          <div class="mx-auto max-w-6xl px-4">
            <app-section-heading
              title="Doctors offering this therapy"
              headingId="t-doctors-title"
            />
            <ul class="m-0 grid list-none gap-6 p-0 sm:grid-cols-2 lg:grid-cols-4">
              @for (d of doctors(); track d.id) {
                <li><app-doctor-card [doctor]="d" /></li>
              }
            </ul>
          </div>
        </section>
      }
      @if (related().length) {
        <section class="mx-auto max-w-6xl px-4 py-14" aria-labelledby="related-title">
          <app-section-heading title="Related therapies" headingId="related-title" />
          <ul class="m-0 grid list-none gap-6 p-0 sm:grid-cols-2 lg:grid-cols-3">
            @for (r of related(); track r.id) {
              <li>
                <app-catalogue-card
                  [name]="r.name"
                  [details]="r.details"
                  [imageUrl]="r.imageUrl"
                  [link]="['/treatments', category(), slug(r)]"
                />
              </li>
            }
          </ul>
        </section>
      }
      <app-page-cta [whatsappText]="'Hello, I would like to know more about ' + t.name + '.'" />
    } @else {
      <div class="mx-auto max-w-6xl px-4 py-20">
        <app-empty-state page title="Treatment not found" message="It may have been renamed.">
          <a matButton="outlined" routerLink="/treatments">Browse all treatments</a>
        </app-empty-state>
      </div>
    }
  `,
})
export class TreatmentPage {
  readonly category = input.required<string>();
  readonly treatment = input.required<string>();

  private readonly data = inject(HeroData);
  protected readonly categories = this.data.categories();
  protected readonly treatments = this.data.treatments();
  private readonly allDoctors = this.data.doctors();
  protected readonly slug = slugOf;
  protected readonly img = (url: string, w: number) => cloudinaryUrl(url, w);
  protected readonly srcset = (url: string) => cloudinarySrcset(url, [480, 720, 960]);

  protected readonly currentCategory = computed(() =>
    findBySlug(this.categories.value(), this.category()),
  );
  protected readonly currentTreatment = computed(() => {
    const c = this.currentCategory();
    const inCategory = (this.treatments.value() ?? []).filter((t) => !c || t.categoryId === c.id);
    return findBySlug(inCategory, this.treatment());
  });
  protected readonly doctors = computed(() => {
    const t = this.currentTreatment();
    return t ? (this.allDoctors.value() ?? []).filter((d) => offersTreatment(d, t.id)) : [];
  });
  protected readonly related = computed(() => {
    const t = this.currentTreatment();
    return t
      ? (this.treatments.value() ?? [])
          .filter((x) => x.categoryId === t.categoryId && x.id !== t.id)
          .slice(0, 3)
      : [];
  });
  protected readonly crumbs = computed<Crumb[]>(() => [
    { label: 'Home', link: '/' },
    { label: 'Treatments', link: '/treatments' },
    { label: this.currentCategory()?.name ?? '…', link: `/treatments/${this.category()}` },
    {
      label: this.currentTreatment()?.name ?? 'Not found',
      link: `/treatments/${this.category()}/${this.treatment()}`,
    },
  ]);

  constructor() {
    const seo = inject(Seo);
    effect(() => {
      const t = this.currentTreatment();
      const path = `/treatments/${this.category()}/${this.treatment()}`;
      if (!t) {
        if (!this.treatments.isLoading()) {
          seo.set({
            title: 'Treatment not found',
            description: 'This treatment could not be found.',
            path,
            noindex: true,
          });
        }
        return;
      }
      const abs = (p: string) => seo.absolute(p);
      seo.set({
        title: `${t.name} · ${this.currentCategory()?.name ?? 'Ayurvedic therapy'}`,
        description: excerpt(
          `${t.name}: ${t.details}. Ayurvedic therapy in Rajkot with Dr. Shreya.`,
        ),
        path,
        image: t.imageUrl,
        jsonLd: [breadcrumbLd(this.crumbs(), abs), procedureLd(t, path, abs)],
      });
    });
  }
}
