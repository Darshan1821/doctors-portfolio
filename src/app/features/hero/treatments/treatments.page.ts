import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideArrowRight } from '@lucide/angular';
import { slugOf } from '../../../data/slug';
import { RevealDirective } from '../../../shared/motion/reveal.directive';
import { Seo } from '../../../shared/seo/seo';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Skeleton } from '../../../shared/ui/skeleton';
import { HeroData } from '../data/hero-data';
import { breadcrumbLd } from '../data/structured-data';
import { CatalogueCard } from '../ui/catalogue-card';
import { Crumb, PageHeader } from '../ui/page-header';
import { PageCta } from '../ui/page-cta';

@Component({
  selector: 'app-treatments-page',
  imports: [
    RouterLink,
    LucideArrowRight,
    RevealDirective,
    EmptyState,
    Skeleton,
    CatalogueCard,
    PageHeader,
    PageCta,
  ],
  template: `
    <app-page-header
      background="treatments-bg"
      eyebrow="What we offer"
      title="Ayurvedic treatments"
      lead="From classical Panchakarma to para-surgical therapies, each treatment is planned around your Prakriti and condition."
      [crumbs]="crumbs"
    />
    <div class="mx-auto max-w-6xl px-4 py-12">
      @if (categories.isLoading()) {
        <app-skeleton [rows]="4" label="Loading treatments" />
      } @else if (categories.error()) {
        <app-empty-state tone="error" title="Treatments are unavailable right now" />
      } @else {
        @for (g of groups(); track g.category.id) {
          <section appReveal class="py-8" [attr.aria-labelledby]="'cat-' + g.category.id">
            <div class="mb-6 flex flex-wrap items-end justify-between gap-3">
              <div class="max-w-2xl">
                <h2 [id]="'cat-' + g.category.id" class="m-0 text-3xl italic">
                  {{ g.category.name }}
                </h2>
                <p class="m-0 mt-2 text-ink-soft">{{ g.category.details }}</p>
              </div>
              <a
                [routerLink]="['/treatments', g.slug]"
                class="inline-flex min-h-11 items-center gap-1 font-bold text-olive-dark"
              >
                About {{ g.category.name }}
                <svg lucideArrowRight [size]="16" aria-hidden="true"></svg>
              </a>
            </div>
            <ul class="m-0 grid list-none gap-6 p-0 sm:grid-cols-2 lg:grid-cols-3">
              @for (t of g.treatments; track t.id) {
                <li>
                  <app-catalogue-card
                    [name]="t.name"
                    [details]="t.details"
                    [imageUrl]="t.imageUrl"
                    [link]="['/treatments', g.slug, slug(t)]"
                  />
                </li>
              } @empty {
                <li class="col-span-full text-ink-soft">
                  Therapies in this group will be listed soon.
                </li>
              }
            </ul>
          </section>
        } @empty {
          <app-empty-state title="Treatments will be listed soon" />
        }
      }
    </div>
    <app-page-cta />
  `,
})
export class TreatmentsPage {
  private readonly data = inject(HeroData);
  protected readonly categories = this.data.categories();
  private readonly treatments = this.data.treatments();
  protected readonly slug = slugOf;
  protected readonly crumbs: Crumb[] = [{ label: 'Home', link: '/' }, { label: 'Treatments' }];

  protected readonly groups = computed(() =>
    (this.categories.value() ?? []).map((category) => ({
      category,
      slug: slugOf(category),
      treatments: (this.treatments.value() ?? []).filter((t) => t.categoryId === category.id),
    })),
  );

  constructor() {
    const seo = inject(Seo);
    seo.set({
      title: 'Ayurvedic treatments',
      description:
        'Panchakarma, Shodhana, para-surgical and preventive Ayurvedic therapies in Rajkot, planned around your constitution.',
      path: '/treatments',
      jsonLd: breadcrumbLd(this.crumbs, (p) => seo.absolute(p)),
    });
  }
}
