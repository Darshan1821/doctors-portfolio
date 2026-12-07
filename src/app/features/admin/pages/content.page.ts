import { Component, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTabsModule } from '@angular/material/tabs';
import { Blog, Faq, Testimonial } from '../../../data/models';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Skeleton } from '../../../shared/ui/skeleton';
import { AdminData } from '../../../data/admin-data';
import { PortalPage } from '../../../shared/ui/portal-page';
import { formatDateTime } from '../../../shared/ui/format';
import { Toast } from '../../../shared/ui/toast';

interface Row {
  id: string;
  title: string;
  body: string;
  meta: string;
  on: boolean;
}

interface Kind {
  key: 'testimonials' | 'faqs' | 'blogs';
  /** The legacy-compatible visibility field of each collection. */
  field: 'published' | 'active' | 'status';
  label: string;
  empty: string;
}

const KINDS: Kind[] = [
  {
    key: 'testimonials',
    field: 'published',
    label: 'Testimonials',
    empty: 'Testimonials appear when patients agree to publish their feedback.',
  },
  {
    key: 'faqs',
    field: 'active',
    label: 'FAQs',
    empty: 'Doctors write FAQs from their workspace.',
  },
  {
    key: 'blogs',
    field: 'status',
    label: 'Blog posts',
    empty: 'Doctors write blog posts from their workspace.',
  },
];

/** ADM-8: hide anything inappropriate from the website. Doctors write the content; admin moderates. */
@Component({
  selector: 'app-admin-content',
  imports: [PortalPage, MatTabsModule, MatButtonModule, MatSlideToggleModule, Skeleton, EmptyState],
  template: `
    <app-portal-page
      title="Content"
      description="Patient stories, FAQs and blog posts on the website. Hiding keeps the item; it can be shown again."
    >
      <mat-tab-group mat-stretch-tabs="false" animationDuration="150ms">
        @for (k of kinds; track k.key) {
          <mat-tab [label]="k.label">
            <div class="grid gap-4 pt-5">
              @if (content.isLoading() && !content.hasValue()) {
                <app-skeleton [label]="'Loading ' + k.label" [rows]="4" />
              } @else if (content.error()) {
                <app-empty-state framed tone="error" title="Content could not be loaded">
                  <button matButton="outlined" type="button" (click)="content.reload()">
                    Retry
                  </button>
                </app-empty-state>
              } @else if (!rows(k).length) {
                <app-empty-state
                  framed
                  [title]="'No ' + k.label.toLowerCase() + ' yet'"
                  [message]="k.empty"
                />
              } @else {
                <ul class="cards" [attr.aria-label]="k.label">
                  @for (r of rows(k); track r.id) {
                    <li class="card" [class.off]="!r.on">
                      <div class="grid min-w-0 flex-1 gap-1">
                        <h2 class="m-0 text-lg">{{ r.title }}</h2>
                        <p class="m-0 text-sm text-ink-soft">{{ r.meta }}</p>
                        <p class="body">{{ r.body }}</p>
                      </div>
                      <mat-slide-toggle
                        [checked]="r.on"
                        [disabled]="busy() === r.id"
                        (change)="toggle(k, r, $event.checked)"
                        [aria-label]="(r.on ? 'Hide ' : 'Show ') + r.title"
                        >{{ r.on ? 'On website' : 'Hidden' }}</mat-slide-toggle
                      >
                    </li>
                  }
                </ul>
              }
            </div>
          </mat-tab>
        }
      </mat-tab-group>
    </app-portal-page>
  `,
  styles: `
    .cards {
      display: grid;
      gap: 1rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .card {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      gap: 1rem;
      padding: 1.25rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
    }
    .card.off {
      background: var(--app-sand-light);
    }
    .body {
      margin: 0.25rem 0 0;
      max-width: 75ch;
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
  `,
})
export class AdminContentPage {
  private readonly data = inject(AdminData);
  private readonly toast = inject(Toast);
  protected readonly kinds = KINDS;
  protected readonly busy = signal<string | null>(null);

  protected readonly content = resource({
    loader: async () => {
      const [testimonials, faqs, blogs] = await Promise.all([
        this.data.cachedList<Testimonial>('testimonials'),
        this.data.cachedList<Faq>('faqs'),
        this.data.cachedList<Blog>('blogs'),
      ]);
      return { testimonials, faqs, blogs };
    },
  });

  protected rows(k: Kind): Row[] {
    const c = this.content.value();
    if (!c) return [];
    switch (k.key) {
      case 'testimonials':
        return c.testimonials.map((t) => ({
          id: t.id,
          title: `${t.displayName} · ${'★'.repeat(Math.round(t.ratings || 0))}`,
          body: t.details,
          meta: [t.doctorName, t.clinicName, formatDateTime(t.publishedAt)]
            .filter(Boolean)
            .join(' · '),
          on: t.published === true,
        }));
      case 'faqs':
        return [...c.faqs]
          .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
          .map((f) => ({
            id: f.id,
            title: f.question,
            body: f.answer,
            meta: 'FAQ',
            on: f.active === true,
          }));
      case 'blogs':
        return [...c.blogs]
          .sort((a, b) => (b.createdAt?.getTime?.() ?? 0) - (a.createdAt?.getTime?.() ?? 0))
          .map((b) => ({
            id: b.id,
            title: b.title,
            body: b.excerpt || b.details,
            meta: [formatDateTime(b.createdAt), b.tags?.join(', ')].filter(Boolean).join(' · '),
            on: b.status === true,
          }));
    }
  }

  protected async toggle(k: Kind, r: Row, on: boolean): Promise<void> {
    this.busy.set(r.id);
    try {
      await this.data.update(`${k.key}/${r.id}`, { [k.field]: on });
      this.toast.ok(on ? 'Shown on the website.' : 'Hidden from the website.');
    } catch (err) {
      this.toast.error(err);
    } finally {
      this.busy.set(null);
      this.content.reload();
    }
  }
}
