import { Component, computed, effect, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { slugOf } from '../../../data/slug';
import { RevealDirective } from '../../../shared/motion/reveal.directive';
import { Seo } from '../../../shared/seo/seo';
import { EmptyState } from '../../../shared/ui/empty-state';
import { SectionHeading } from '../../../shared/ui/section-heading';
import { Skeleton } from '../../../shared/ui/skeleton';
import { HeroData, findBySlug } from '../data/hero-data';
import { breadcrumbLd, excerpt, procedureLd } from '../data/structured-data';
import { CatalogueCard } from '../ui/catalogue-card';
import { DoctorCard } from '../ui/doctor-card';
import { Crumb, PageHeader } from '../ui/page-header';
import { PageCta } from '../ui/page-cta';

/** `/treatments/:category` (HERO-2). */
@Component({
  selector: 'app-category-page',
  imports: [
    MatButtonModule,
    RouterLink,
    RevealDirective,
    EmptyState,
    SectionHeading,
    Skeleton,
    CatalogueCard,
    DoctorCard,
    PageHeader,
    PageCta,
  ],
  template: `
    @if (categories.isLoading()) {
      <div class="mx-auto max-w-6xl px-4 py-16">
        <app-skeleton [rows]="4" label="Loading treatment" />
      </div>
    } @else if (current(); as c) {
      <app-page-header
        background="treatments-bg"
        eyebrow="Treatment"
        [title]="c.name"
        [lead]="c.details"
        [crumbs]="crumbs()"
      />
      <section class="mx-auto max-w-6xl px-4 py-14" aria-labelledby="therapies-title">
        <app-section-heading title="Therapies" headingId="therapies-title" />
        <ul class="m-0 grid list-none gap-6 p-0 sm:grid-cols-2 lg:grid-cols-3">
          @for (t of treatments(); track t.id; let i = $index) {
            <li appReveal [revealDelay]="(i % 3) * 80">
              <app-catalogue-card
                [name]="t.name"
                [details]="t.details"
                [imageUrl]="t.imageUrl"
                [link]="['/treatments', category(), slug(t)]"
              />
            </li>
          } @empty {
            <li class="col-span-full"><app-empty-state title="Therapies will be listed soon" /></li>
          }
        </ul>
      </section>
      @if (doctors().length) {
        <section class="bg-sand-light/50 py-14" aria-labelledby="cat-doctors-title">
          <div class="mx-auto max-w-6xl px-4">
            <app-section-heading
              title="Doctors"
              headingId="cat-doctors-title"
              [subtitle]="'Offering ' + c.name"
            />
            <ul class="m-0 grid list-none gap-6 p-0 sm:grid-cols-2 lg:grid-cols-4">
              @for (d of doctors(); track d.id) {
                <li><app-doctor-card [doctor]="d" /></li>
              }
            </ul>
          </div>
        </section>
      }
      <app-page-cta [whatsappText]="'Hello, I would like to know more about ' + c.name + '.'" />
    } @else {
      <div class="mx-auto max-w-6xl px-4 py-20">
        <app-empty-state page title="Treatment not found" message="It may have been renamed.">
          <a matButton="outlined" routerLink="/treatments">Browse all treatments</a>
        </app-empty-state>
      </div>
    }
  `,
})
export class CategoryPage {
  /** Route param. */
  readonly category = input.required<string>();

  private readonly data = inject(HeroData);
  protected readonly categories = this.data.categories();
  private readonly allTreatments = this.data.treatments();
  private readonly allDoctors = this.data.doctors();
  protected readonly slug = slugOf;

  protected readonly current = computed(() => findBySlug(this.categories.value(), this.category()));
  protected readonly treatments = computed(() => {
    const c = this.current();
    return c ? (this.allTreatments.value() ?? []).filter((t) => t.categoryId === c.id) : [];
  });
  protected readonly doctors = computed(() => {
    const ids = new Set(this.treatments().map((t) => t.id));
    return (this.allDoctors.value() ?? []).filter(
      (d) => !d.treatmentIds?.length || d.treatmentIds.some((id) => ids.has(id)),
    );
  });
  protected readonly crumbs = computed<Crumb[]>(() => [
    { label: 'Home', link: '/' },
    { label: 'Treatments', link: '/treatments' },
    { label: this.current()?.name ?? 'Not found', link: `/treatments/${this.category()}` },
  ]);

  constructor() {
    const seo = inject(Seo);
    effect(() => {
      const c = this.current();
      const path = `/treatments/${this.category()}`;
      if (!c) {
        if (!this.categories.isLoading()) {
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
        title: `${c.name} · Ayurvedic treatment in Rajkot`,
        description: excerpt(
          `${c.details} Therapies: ${this.treatments()
            .map((t) => t.name)
            .join(', ')}.`,
        ),
        path,
        image: c.imageUrl,
        jsonLd: [
          breadcrumbLd(this.crumbs(), abs),
          ...this.treatments().map((t) => procedureLd(t, `${path}/${slugOf(t)}`, abs)),
        ],
      });
    });
  }
}
