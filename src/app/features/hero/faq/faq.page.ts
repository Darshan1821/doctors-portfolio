import { Component, effect, inject } from '@angular/core';
import { MatExpansionModule } from '@angular/material/expansion';
import { Seo } from '../../../shared/seo/seo';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Skeleton } from '../../../shared/ui/skeleton';
import { HeroData } from '../data/hero-data';
import { breadcrumbLd, faqLd } from '../data/structured-data';
import { Crumb, PageHeader } from '../ui/page-header';
import { PageCta } from '../ui/page-cta';

/** `/faq` (HERO-6). Per-doctor FAQs arrive with the doctor portal (P6). */
@Component({
  selector: 'app-faq-page',
  imports: [MatExpansionModule, EmptyState, Skeleton, PageHeader, PageCta],
  template: `
    <app-page-header
      background="testimonial-bg"
      eyebrow="Good to know"
      title="Frequently asked questions"
      [crumbs]="crumbs"
    />
    <div class="mx-auto max-w-3xl px-4 py-14">
      @if (faqs.isLoading()) {
        <app-skeleton [rows]="5" label="Loading questions" />
      } @else if (faqs.error()) {
        <app-empty-state tone="error" title="Questions are unavailable right now" />
      } @else {
        <mat-accordion displayMode="flat" multi>
          @for (f of faqs.value(); track f.id) {
            <mat-expansion-panel class="!mb-3 !rounded-md !shadow-soft">
              <mat-expansion-panel-header class="!h-auto !py-4">
                <mat-panel-title class="!font-display !text-xl">{{ f.question }}</mat-panel-title>
              </mat-expansion-panel-header>
              <p class="m-0 whitespace-pre-line leading-relaxed text-ink-soft">{{ f.answer }}</p>
            </mat-expansion-panel>
          } @empty {
            <app-empty-state
              title="No questions yet"
              message="Ask us anything on WhatsApp or through the contact form."
            />
          }
        </mat-accordion>
      }
    </div>
    <app-page-cta
      title="Still have a question?"
      text="Message us, or book a consultation to discuss it with the doctor."
    />
  `,
})
export class FaqPage {
  protected readonly faqs = inject(HeroData).faqs();
  protected readonly crumbs: Crumb[] = [{ label: 'Home', link: '/' }, { label: 'FAQ' }];

  constructor() {
    const seo = inject(Seo);
    effect(() => {
      const list = this.faqs.value() ?? [];
      seo.set({
        title: 'Frequently asked questions',
        description:
          'Answers about Ayurvedic consultations, Panchakarma, appointments and payments.',
        path: '/faq',
        // Nothing published yet: keep the empty page out of search results (and the sitemap).
        noindex: !this.faqs.isLoading() && !list.length,
        jsonLd: [
          breadcrumbLd(this.crumbs, (p) => seo.absolute(p)),
          ...(list.length ? [faqLd(list)] : []),
        ],
      });
    });
  }
}
