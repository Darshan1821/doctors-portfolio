import { Component, inject, signal } from '@angular/core';
import { FormField, form, maxLength, minLength, required, submit } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Treatment, TreatmentCategory } from '../../../data/models';
import { slugify } from '../../../data/slug';
import { AdminData } from '../../../data/admin-data';
import { ImageField } from '../../../shared/ui/image-field';
import { Toast } from '../../../shared/ui/toast';

export type CatalogueDialogData =
  | { kind: 'category'; item?: TreatmentCategory }
  | { kind: 'treatment'; item?: Treatment; categories: TreatmentCategory[]; categoryId?: string };

interface Model {
  name: string;
  slug: string;
  details: string;
  categoryId: string;
}

/** Add / edit a treatment category or a treatment (ADM-5). Legacy field names kept. */
@Component({
  selector: 'app-catalogue-dialog',
  imports: [
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    FormField,
    ImageField,
  ],
  template: `
    <h2 mat-dialog-title>{{ (d.item ? 'Edit ' : 'Add ') + noun }}</h2>
    <form (submit)="save($event)" novalidate>
      <mat-dialog-content>
        <div class="app-form-grid">
          @if (d.kind === 'treatment') {
            <mat-form-field>
              <mat-label>Category</mat-label>
              <mat-select [formField]="f.categoryId">
                @for (c of d.categories; track c.id) {
                  <mat-option [value]="c.id">{{ c.name }}</mat-option>
                }
              </mat-select>
              <mat-error>Choose a category.</mat-error>
            </mat-form-field>
          }
          <mat-form-field>
            <mat-label>Name</mat-label>
            <input matInput [formField]="f.name" (blur)="suggestSlug()" cdkFocusInitial />
            <mat-error>Enter a name (2–120 characters).</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Web address</mat-label>
            <input matInput [formField]="f.slug" />
            <mat-hint
              >{{ prefix }}{{ f.slug().value() || 'web-address' }} · changing it breaks old
              links</mat-hint
            >
            <mat-error>Use lowercase letters, numbers and hyphens.</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Description</mat-label>
            <textarea matInput [formField]="f.details" rows="6"></textarea>
            <mat-hint align="end">{{ f.details().value().length }} / 4000</mat-hint>
            <mat-error>Write a short description (at least 10 characters).</mat-error>
          </mat-form-field>
          <app-image-field label="Image" [target]="d.kind" [(url)]="image" />
          @if (error()) {
            <p class="m-0 text-sm text-error" role="alert">{{ error() }}</p>
          }
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close>Cancel</button>
        <button matButton="filled" type="submit" [disabled]="f().submitting()">
          {{ f().submitting() ? 'Saving…' : 'Save' }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class CatalogueDialog {
  protected readonly d = inject<CatalogueDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<CatalogueDialog, boolean>);
  private readonly data = inject(AdminData);
  private readonly toast = inject(Toast);

  protected readonly noun = this.d.kind === 'category' ? 'category' : 'treatment';
  protected readonly prefix = this.d.kind === 'category' ? '/treatments/' : '/treatments/…/';
  protected readonly image = signal<string | null>(this.d.item?.imageUrl ?? null);
  protected readonly error = signal('');

  private readonly model = signal<Model>({
    name: this.d.item?.name ?? '',
    slug: this.d.item?.slug ?? (this.d.item ? slugify(this.d.item.name) : ''),
    details: this.d.item?.details ?? '',
    categoryId:
      this.d.kind === 'treatment'
        ? (this.d.item?.categoryId ?? this.d.categoryId ?? this.d.categories[0]?.id ?? '')
        : '',
  });
  protected readonly f = form(this.model, (p) => {
    required(p.name);
    minLength(p.name, 2);
    maxLength(p.name, 120);
    required(p.slug);
    maxLength(p.slug, 120);
    required(p.details);
    minLength(p.details, 10);
    maxLength(p.details, 4000);
    if (this.d.kind === 'treatment') required(p.categoryId);
  });

  /** Fill the web address from the name once, for new items. */
  protected suggestSlug(): void {
    const m = this.model();
    if (!m.slug && m.name) this.model.set({ ...m, slug: slugify(m.name) });
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set('');
    const m = this.model();
    const slug = slugify(m.slug);
    if (slug !== m.slug) this.model.set({ ...m, slug });
    await submit(this.f, async () => {
      const base = {
        name: m.name.trim(),
        slug,
        details: m.details.trim(),
        imageUrl: this.image() ?? null,
      };
      const data =
        this.d.kind === 'treatment'
          ? {
              ...base,
              categoryId: m.categoryId,
              // The legacy site shows this name without a lookup.
              categoryName: this.d.categories.find((c) => c.id === m.categoryId)?.name ?? null,
            }
          : base;
      const col = this.d.kind === 'category' ? 'treatment-categories' : 'treatments';
      try {
        if (this.d.item) await this.data.update(`${col}/${this.d.item.id}`, data);
        else await this.data.create(col, { ...data, status: true });
        this.toast.ok(`${this.noun[0].toUpperCase() + this.noun.slice(1)} saved.`);
        this.ref.close(true);
      } catch {
        this.error.set(`The ${this.noun} could not be saved. Please try again.`);
      }
    });
  }
}
