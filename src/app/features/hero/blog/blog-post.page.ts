import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { cloudinaryUrl } from '../../../shared/media/cloudinary';
import { Seo } from '../../../shared/seo/seo';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Skeleton } from '../../../shared/ui/skeleton';
import { HeroData } from '../data/hero-data';
import { blogPostingLd, breadcrumbLd, excerpt } from '../data/structured-data';
import { PageCta } from '../ui/page-cta';

/**
 * `/blog/:slug` (HERO-5). The body is rendered as plain text paragraphs; rich text
 * (sanitised Markdown) arrives with the doctor's blog editor in P6.
 */
@Component({
  selector: 'app-blog-post-page',
  imports: [DatePipe, MatButtonModule, RouterLink, EmptyState, Skeleton, PageCta],
  template: `
    @if (blogs.isLoading()) {
      <div class="mx-auto max-w-3xl px-4 py-16">
        <app-skeleton [rows]="6" label="Loading article" />
      </div>
    } @else if (post(); as b) {
      <article class="mx-auto max-w-3xl px-4 py-12">
        <nav aria-label="Breadcrumb" class="mb-6 text-sm text-ink-soft">
          <a routerLink="/" class="text-ink-soft">Home</a> /
          <a routerLink="/blog" class="text-ink-soft">Blog</a>
        </nav>
        <header class="grid gap-3">
          <time
            class="text-xs font-bold uppercase tracking-[0.15em] text-gold-text"
            [attr.datetime]="b.createdAt"
          >
            {{ b.createdAt | date: 'longDate' }}
          </time>
          <h1 class="m-0 text-4xl italic leading-tight md:text-5xl">{{ b.title }}</h1>
          @if (b.tags.length) {
            <ul class="m-0 flex list-none flex-wrap gap-2 p-0" aria-label="Tags">
              @for (t of b.tags; track t) {
                <li class="rounded-full bg-sand-light px-3 py-1 text-xs font-bold">{{ t }}</li>
              }
            </ul>
          }
        </header>
        @if (b.coverImageUrl) {
          <img
            [src]="cover()"
            alt=""
            width="960"
            height="540"
            class="my-8 aspect-video w-full rounded-lg object-cover"
            fetchpriority="high"
          />
        }
        <div class="prose mt-8 grid gap-5 text-lg leading-relaxed">
          @for (p of paragraphs(); track $index) {
            <p class="m-0">{{ p }}</p>
          }
        </div>
      </article>
      <app-page-cta />
    } @else {
      <div class="mx-auto max-w-3xl px-4 py-20">
        <app-empty-state page title="Article not found" message="It may have been unpublished.">
          <a matButton="outlined" routerLink="/blog">See all articles</a>
        </app-empty-state>
      </div>
    }
  `,
})
export class BlogPostPage {
  readonly slug = input.required<string>();
  protected readonly blogs = inject(HeroData).blogs();
  protected readonly post = computed(() => this.blogs.value()?.find((b) => b.slug === this.slug()));
  protected readonly cover = computed(() => cloudinaryUrl(this.post()?.coverImageUrl, 960));
  protected readonly paragraphs = computed(() =>
    (this.post()?.details ?? '')
      .replace(/<[^>]*>/g, '')
      .split(/\n\s*\n|\r\n\s*\r\n/)
      .map((p) => p.trim())
      .filter(Boolean),
  );

  constructor() {
    const seo = inject(Seo);
    effect(() => {
      const b = this.post();
      const path = `/blog/${this.slug()}`;
      if (!b) {
        if (!this.blogs.isLoading()) {
          seo.set({
            title: 'Article not found',
            description: 'This article could not be found.',
            path,
            noindex: true,
          });
        }
        return;
      }
      const abs = (p: string) => seo.absolute(p);
      seo.set({
        title: b.title,
        description: excerpt(b.excerpt || b.details),
        path,
        type: 'article',
        image: b.coverImageUrl,
        jsonLd: [
          breadcrumbLd(
            [
              { label: 'Home', link: '/' },
              { label: 'Blog', link: '/blog' },
              { label: b.title, link: path },
            ],
            abs,
          ),
          blogPostingLd(b, abs),
        ],
      });
    });
  }
}
