import { Component, Injector, computed, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { LucidePencil, LucidePlus } from '@lucide/angular';
import { Treatment, TreatmentCategory } from '../../../data/models';
import { cloudinaryUrl } from '../../../shared/media/cloudinary';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Skeleton } from '../../../shared/ui/skeleton';
import { AdminData } from '../../../data/admin-data';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Toast } from '../../../shared/ui/toast';
import { CatalogueDialog, CatalogueDialogData } from './catalogue-dialog';

/** ADM-5: categories and their treatments in one view. Hidden, never deleted. */
@Component({
  selector: 'app-admin-treatments',
  imports: [
    PortalPage,
    MatButtonModule,
    MatSlideToggleModule,
    Skeleton,
    EmptyState,
    LucidePlus,
    LucidePencil,
  ],
  template: `
    <app-portal-page
      title="Treatments"
      description="Categories and treatments shown on the website. Hide one to take it off the site without losing it."
    >
      <button actions matButton="filled" type="button" (click)="editCategory()">
        <svg lucidePlus matButtonIcon [size]="18" aria-hidden="true"></svg>Add category
      </button>

      @if (catalogue.isLoading() && !catalogue.hasValue()) {
        <app-skeleton label="Loading treatments" [rows]="6" />
      } @else if (catalogue.error()) {
        <app-empty-state framed tone="error" title="Treatments could not be loaded">
          <button matButton="outlined" type="button" (click)="catalogue.reload()">Retry</button>
        </app-empty-state>
      } @else if (!groups().length) {
        <app-empty-state
          framed
          title="No categories yet"
          message="Add a category, then its treatments."
        />
      } @else {
        @for (g of groups(); track g.category.id) {
          <section class="group" [attr.aria-labelledby]="'cat-' + g.category.id">
            <div class="group-head" [class.off]="!g.category.status">
              @if (thumb(g.category.imageUrl); as src) {
                <img [src]="src" alt="" width="64" height="48" class="thumb" />
              }
              <div class="grid min-w-0 flex-1 gap-0.5">
                <h2 class="m-0 text-2xl" [id]="'cat-' + g.category.id">{{ g.category.name }}</h2>
                <p class="m-0 text-sm text-ink-soft">
                  {{ g.items.length }} treatment{{ g.items.length === 1 ? '' : 's' }}
                </p>
              </div>
              <div class="controls">
                <mat-slide-toggle
                  [checked]="g.category.status"
                  [disabled]="busy() === g.category.id"
                  (change)="toggle('treatment-categories', g.category, $event.checked)"
                  >{{ g.category.status ? 'Shown' : 'Hidden' }}</mat-slide-toggle
                >
                <button
                  matButton="outlined"
                  type="button"
                  (click)="editCategory(g.category)"
                  [attr.aria-label]="'Edit category ' + g.category.name"
                >
                  <svg lucidePencil matButtonIcon [size]="16" aria-hidden="true"></svg>Edit
                </button>
                <button
                  matButton
                  type="button"
                  (click)="editTreatment(undefined, g.category.id)"
                  [attr.aria-label]="'Add treatment to ' + g.category.name"
                >
                  <svg lucidePlus matButtonIcon [size]="16" aria-hidden="true"></svg>Treatment
                </button>
              </div>
            </div>
            @if (g.items.length) {
              <ul class="items" [attr.aria-label]="'Treatments in ' + g.category.name">
                @for (t of g.items; track t.id) {
                  <li class="item" [class.off]="!t.status">
                    <span class="min-w-0 flex-1 font-semibold">{{ t.name }}</span>
                    <mat-slide-toggle
                      [checked]="t.status"
                      [disabled]="busy() === t.id"
                      (change)="toggle('treatments', t, $event.checked)"
                      [aria-label]="(t.status ? 'Hide ' : 'Show ') + t.name"
                      >{{ t.status ? 'Shown' : 'Hidden' }}</mat-slide-toggle
                    >
                    <button
                      matButton
                      type="button"
                      (click)="editTreatment(t)"
                      [attr.aria-label]="'Edit ' + t.name"
                    >
                      <svg lucidePencil matButtonIcon [size]="16" aria-hidden="true"></svg>Edit
                    </button>
                  </li>
                }
              </ul>
            }
          </section>
        }
        @if (orphans().length) {
          <section class="group">
            <h2 class="m-0 text-xl">Without a category</h2>
            <ul class="items">
              @for (t of orphans(); track t.id) {
                <li class="item">
                  <span class="flex-1">{{ t.name }}</span>
                  <button matButton type="button" (click)="editTreatment(t)">Edit</button>
                </li>
              }
            </ul>
          </section>
        }
      }
    </app-portal-page>
  `,
  styles: `
    .group {
      display: grid;
      gap: 0.75rem;
      padding: 1.25rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
    }
    .group-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 1rem;
    }
    .group-head.off,
    .item.off {
      opacity: 0.7;
    }
    .thumb {
      width: 64px;
      height: 48px;
      border-radius: var(--app-radius-sm);
      object-fit: cover;
    }
    .controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 1rem;
    }
    .items {
      display: grid;
      margin: 0;
      padding: 0;
      list-style: none;
      border-top: 1px solid var(--mat-sys-outline-variant);
    }
    .item {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 1rem;
      padding: 0.5rem 0;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    .item:last-child {
      border-bottom: 0;
    }
  `,
})
export class AdminTreatmentsPage {
  private readonly data = inject(AdminData);
  private readonly dialog = inject(MatDialog);
  // Dialogs attach to the root injector; pass ours so they see route providers (AdminData).
  private readonly injector = inject(Injector);
  private readonly toast = inject(Toast);
  protected readonly busy = signal<string | null>(null);
  protected readonly thumb = (u?: string) => cloudinaryUrl(u, 128);

  protected readonly catalogue = resource({
    loader: async () => {
      const [categories, treatments] = await Promise.all([
        this.data.cachedList<TreatmentCategory>('treatment-categories', { orderBy: ['name'] }),
        this.data.cachedList<Treatment>('treatments', { orderBy: ['name'] }),
      ]);
      return { categories, treatments };
    },
  });

  protected readonly groups = computed(() => {
    const c = this.catalogue.value();
    if (!c) return [];
    return c.categories.map((category) => ({
      category,
      items: c.treatments.filter((t) => t.categoryId === category.id),
    }));
  });
  protected readonly orphans = computed(() => {
    const c = this.catalogue.value();
    if (!c) return [];
    const ids = new Set(c.categories.map((x) => x.id));
    return c.treatments.filter((t) => !ids.has(t.categoryId));
  });

  protected editCategory(item?: TreatmentCategory): void {
    this.open({ kind: 'category', item });
  }

  protected editTreatment(item?: Treatment, categoryId?: string): void {
    this.open({
      kind: 'treatment',
      item,
      categoryId,
      categories: this.catalogue.value()?.categories ?? [],
    });
  }

  private open(data: CatalogueDialogData): void {
    this.dialog
      .open(CatalogueDialog, { injector: this.injector, data, width: '40rem', maxWidth: '96vw' })
      .afterClosed()
      .subscribe((saved) => saved && this.catalogue.reload());
  }

  protected async toggle(
    col: 'treatments' | 'treatment-categories',
    item: { id: string; name: string },
    status: boolean,
  ): Promise<void> {
    this.busy.set(item.id);
    try {
      await this.data.update(`${col}/${item.id}`, { status });
      this.toast.ok(status ? `${item.name} is shown on the website.` : `${item.name} is hidden.`);
    } catch (err) {
      this.toast.error(err);
    } finally {
      this.busy.set(null);
      this.catalogue.reload();
    }
  }
}
