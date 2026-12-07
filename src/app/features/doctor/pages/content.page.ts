import { valueOf } from '../../../shared/resource-value';
import { Component, Injector, computed, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTabsModule } from '@angular/material/tabs';
import { RouterLink } from '@angular/router';
import { LucideArrowDown, LucideArrowUp, LucidePencil, LucidePlus } from '@lucide/angular';
import { FirestoreData } from '../../../data/firestore-data';
import { Blog, Faq } from '../../../data/models';
import { EmptyState } from '../../../shared/ui/empty-state';
import { formatDateTime } from '../../../shared/ui/format';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Skeleton } from '../../../shared/ui/skeleton';
import { Toast } from '../../../shared/ui/toast';
import { DoctorWorkspace } from '../data/workspace';
import { FaqDialog, FaqDialogData } from './faq-dialog';

type BlogRow = Blog & { createdDate?: Date };

/** DOC-32, DOC-33: the doctor's own FAQs (ordered) and blog posts. */
@Component({
  selector: 'app-doctor-content',
  imports: [
    PortalPage,
    MatButtonModule,
    MatSlideToggleModule,
    MatTabsModule,
    RouterLink,
    Skeleton,
    EmptyState,
    LucidePlus,
    LucidePencil,
    LucideArrowUp,
    LucideArrowDown,
  ],
  template: `
    <app-portal-page
      title="FAQs & blog"
      description="Answers to common questions and articles, shown on the website under your name. The clinic's admin can hide anything."
    >
      <mat-tab-group mat-stretch-tabs="false" animationDuration="150ms">
        <mat-tab label="FAQs">
          <div class="grid gap-4 pt-5">
            <button matButton="filled" type="button" class="justify-self-start" (click)="editFaq()">
              <svg lucidePlus matButtonIcon [size]="18" aria-hidden="true"></svg>Add a question
            </button>
            @if (faqs.isLoading() && !faqs.hasValue()) {
              <app-skeleton label="Loading FAQs" [rows]="4" />
            } @else if (faqs.error()) {
              <app-empty-state framed tone="error" title="FAQs could not be loaded">
                <button matButton="outlined" type="button" (click)="faqs.reload()">Retry</button>
              </app-empty-state>
            } @else if (!faqs.value()?.length) {
              <app-empty-state
                framed
                title="No questions yet"
                message="Add the questions patients ask you most. They appear on the FAQ page and your profile."
              />
            } @else {
              <ol class="cards" aria-label="Your FAQs, in display order">
                @for (q of faqs.value(); track q.id; let first = $first; let last = $last) {
                  <li class="card" [class.off]="!q.active">
                    <div class="grid min-w-0 flex-1 gap-1">
                      <h2 class="m-0 text-lg">{{ q.question }}</h2>
                      <p class="clamp m-0 text-sm text-ink-soft">{{ q.answer }}</p>
                    </div>
                    <div class="controls">
                      <mat-slide-toggle
                        [checked]="q.active"
                        [disabled]="busy() === q.id"
                        (change)="setFaqActive(q, $event.checked)"
                        [aria-label]="(q.active ? 'Hide ' : 'Show ') + q.question"
                        >{{ q.active ? 'Shown' : 'Hidden' }}</mat-slide-toggle
                      >
                      <button
                        matIconButton
                        type="button"
                        [disabled]="first || !!busy()"
                        (click)="move(q, -1)"
                        [attr.aria-label]="'Move up: ' + q.question"
                      >
                        <svg lucideArrowUp [size]="18" aria-hidden="true"></svg>
                      </button>
                      <button
                        matIconButton
                        type="button"
                        [disabled]="last || !!busy()"
                        (click)="move(q, 1)"
                        [attr.aria-label]="'Move down: ' + q.question"
                      >
                        <svg lucideArrowDown [size]="18" aria-hidden="true"></svg>
                      </button>
                      <button
                        matButton
                        type="button"
                        (click)="editFaq(q)"
                        [attr.aria-label]="'Edit ' + q.question"
                      >
                        <svg lucidePencil matButtonIcon [size]="16" aria-hidden="true"></svg>Edit
                      </button>
                    </div>
                  </li>
                }
              </ol>
            }
          </div>
        </mat-tab>

        <mat-tab label="Blog">
          <div class="grid gap-4 pt-5">
            <a matButton="filled" routerLink="blog/new" class="justify-self-start">
              <svg lucidePlus matButtonIcon [size]="18" aria-hidden="true"></svg>Write a post
            </a>
            @if (blogs.isLoading() && !blogs.hasValue()) {
              <app-skeleton label="Loading posts" [rows]="4" />
            } @else if (blogs.error()) {
              <app-empty-state framed tone="error" title="Posts could not be loaded">
                <button matButton="outlined" type="button" (click)="blogs.reload()">Retry</button>
              </app-empty-state>
            } @else if (!blogs.value()?.length) {
              <app-empty-state
                framed
                title="No posts yet"
                message="Write about seasonal routines, treatments or diet. Posts appear on the website's blog."
              />
            } @else {
              <ul class="cards" aria-label="Your posts">
                @for (b of blogs.value(); track b.id) {
                  <li class="card" [class.off]="!b.status">
                    <div class="grid min-w-0 flex-1 gap-1">
                      <h2 class="m-0 text-lg">{{ b.title }}</h2>
                      <p class="m-0 text-sm text-ink-soft">
                        {{ b.status ? 'Published' : 'Draft' }} ·
                        {{ when(b.createdDate ?? b.createdAt) }}
                      </p>
                    </div>
                    <a
                      matButton="outlined"
                      [routerLink]="['blog', b.id]"
                      [attr.aria-label]="'Edit ' + b.title"
                    >
                      <svg lucidePencil matButtonIcon [size]="16" aria-hidden="true"></svg>Edit
                    </a>
                  </li>
                }
              </ul>
            }
          </div>
        </mat-tab>
      </mat-tab-group>
    </app-portal-page>
  `,
  styles: `
    .cards {
      display: grid;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .card {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem 1rem;
      padding: 1rem 1.25rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
    }
    .card.off {
      opacity: 0.75;
    }
    .controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.25rem 0.5rem;
    }
    .clamp {
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
  `,
})
export class DoctorContentPage {
  private readonly ws = inject(DoctorWorkspace);
  private readonly data = inject(FirestoreData);
  private readonly toast = inject(Toast);
  private readonly dialog = inject(MatDialog);
  // Dialogs attach to the root injector; pass ours so they see route providers.
  private readonly injector = inject(Injector);

  protected readonly busy = signal<string | null>(null);
  protected readonly when = formatDateTime;

  protected readonly faqs = resource({
    params: () => this.ws.uid() || undefined,
    loader: async ({ params: uid }) =>
      (await this.data.cachedList<Faq>('faqs', { where: [['authorUid', '==', uid]] })).sort(
        (a, b) => (a.order ?? 999) - (b.order ?? 999),
      ),
  });
  protected readonly blogs = resource({
    params: () => this.ws.uid() || undefined,
    loader: async ({ params: uid }) =>
      (await this.data.cachedList<BlogRow>('blogs', { where: [['authorUid', '==', uid]] })).sort(
        (a, b) => time(b) - time(a),
      ),
  });
  private readonly nextOrder = computed(
    () => Math.max(0, ...(valueOf(this.faqs) ?? []).map((f) => f.order ?? 0)) + 1,
  );

  protected editFaq(faq?: Faq): void {
    const data: FaqDialogData = { faq, authorUid: this.ws.uid(), nextOrder: this.nextOrder() };
    this.dialog
      .open(FaqDialog, { data, injector: this.injector, width: '40rem', maxWidth: '96vw' })
      .afterClosed()
      .subscribe((saved) => saved && this.faqs.reload());
  }

  protected async setFaqActive(q: Faq, active: boolean): Promise<void> {
    await this.run(
      q.id,
      () => this.data.update(`faqs/${q.id}`, { active }),
      () => this.toast.ok(active ? 'Shown on the website.' : 'Hidden from the website.'),
    );
  }

  /** Swaps display order with the neighbour (renumbers all, so gaps and ties disappear). */
  protected async move(q: Faq, step: -1 | 1): Promise<void> {
    const list = [...(valueOf(this.faqs) ?? [])];
    const i = list.findIndex((f) => f.id === q.id);
    const j = i + step;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    await this.run(q.id, async () => {
      await Promise.all(
        list
          .map((f, k) => ({ f, order: k + 1 }))
          .filter(({ f, order }) => f.order !== order)
          .map(({ f, order }) => this.data.update(`faqs/${f.id}`, { order })),
      );
    });
  }

  private async run(id: string, action: () => Promise<unknown>, done?: () => void): Promise<void> {
    this.busy.set(id);
    try {
      await action();
      done?.();
    } catch (err) {
      this.toast.error(err);
    } finally {
      this.busy.set(null);
      this.faqs.reload();
    }
  }
}

const time = (b: BlogRow) => (b.createdDate ?? b.createdAt)?.getTime?.() ?? 0;
