import { DatePipe } from '@angular/common';
import { Component, inject, effect } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RevealDirective } from '../../../shared/motion/reveal.directive';
import { cloudinaryUrl } from '../../../shared/media/cloudinary';
import { Seo } from '../../../shared/seo/seo';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Skeleton } from '../../../shared/ui/skeleton';
import { HeroData } from '../data/hero-data';
import { breadcrumbLd, excerpt } from '../data/structured-data';
import { Crumb, PageHeader } from '../ui/page-header';

/** `/blog` (HERO-5). */
@Component({
  selector: 'app-blog-list-page',
  imports: [DatePipe, RouterLink, RevealDirective, EmptyState, Skeleton, PageHeader],
  template: `
    <app-page-header
      background="feedback-bg"
      eyebrow="Journal"
      title="Ayurveda for everyday life"
      lead="Articles on diet, seasons, Panchakarma and daily routines."
      [crumbs]="crumbs"
    />
    <div class="mx-auto max-w-6xl px-4 py-14">
      @if (blogs.isLoading()) {
        <app-skeleton [rows]="4" label="Loading articles" />
      } @else if (blogs.error()) {
        <app-empty-state tone="error" title="Articles are unavailable right now" />
      } @else {
        <ul class="m-0 grid list-none gap-8 p-0 md:grid-cols-2 lg:grid-cols-3">
          @for (b of blogs.value(); track b.id; let i = $index) {
            <li appReveal [revealDelay]="(i % 3) * 80">
              <a
                [routerLink]="['/blog', b.slug]"
                class="group grid h-full content-start gap-3 overflow-hidden rounded-lg bg-white text-ink no-underline shadow-soft transition hover:-translate-y-1 hover:shadow-soft-lg"
              >
                @if (b.coverImageUrl) {
                  <img
                    [src]="img(b.coverImageUrl)"
                    alt=""
                    width="640"
                    height="360"
                    loading="lazy"
                    class="aspect-video w-full object-cover"
                  />
                }
                <div class="grid gap-2 p-5">
                  <time
                    class="text-xs font-bold uppercase tracking-[0.15em] text-gold-text"
                    [attr.datetime]="b.createdAt"
                  >
                    {{ b.createdAt | date: 'mediumDate' }}
                  </time>
                  <h2 class="m-0 text-2xl leading-snug">{{ b.title }}</h2>
                  <p class="m-0 line-clamp-3 text-ink-soft">
                    {{ summary(b.excerpt || b.details) }}
                  </p>
                </div>
              </a>
            </li>
          } @empty {
            <li class="col-span-full"><app-empty-state title="Articles coming soon" /></li>
          }
        </ul>
      }
    </div>
  `,
})
export class BlogListPage {
  protected readonly blogs = inject(HeroData).blogs();
  protected readonly crumbs: Crumb[] = [{ label: 'Home', link: '/' }, { label: 'Blog' }];
  protected readonly img = (url: string) => cloudinaryUrl(url, 640);
  protected readonly summary = (t: string) => excerpt(t, 180);

  constructor() {
    const seo = inject(Seo);
    effect(() => {
      const empty = !this.blogs.isLoading() && !this.blogs.value()?.length;
      seo.set({
        title: 'Ayurveda blog',
        description:
          'Practical Ayurveda: diet, seasonal routines, Panchakarma and wellbeing, written by our doctors.',
        path: '/blog',
        // Nothing published yet: keep the empty page out of search results (and the sitemap).
        noindex: empty,
        jsonLd: breadcrumbLd(this.crumbs, (p) => seo.absolute(p)),
      });
    });
  }
}
