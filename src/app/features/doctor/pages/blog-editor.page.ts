import { valueOf } from '../../../shared/resource-value';
import { Component, computed, effect, inject, input, resource, signal } from '@angular/core';
import {
  FormField,
  form,
  maxLength,
  minLength,
  pattern,
  required,
  submit,
} from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { Router, RouterLink } from '@angular/router';
import { LucideArrowLeft } from '@lucide/angular';
import { FirestoreData } from '../../../data/firestore-data';
import { Blog } from '../../../data/models';
import { slugify } from '../../../data/slug';
import { Confirm } from '../../../shared/ui/confirm-dialog';
import { EmptyState } from '../../../shared/ui/empty-state';
import { ImageField } from '../../../shared/ui/image-field';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Skeleton } from '../../../shared/ui/skeleton';
import { Toast } from '../../../shared/ui/toast';
import { DoctorWorkspace } from '../data/workspace';

interface Model {
  title: string;
  slug: string;
  excerpt: string;
  tags: string;
  details: string;
  published: boolean;
}

/**
 * DOC-33: write or edit a blog post. Plain text: paragraphs separated by a blank
 * line, which is how the website renders posts (no HTML is stored or shown).
 */
@Component({
  selector: 'app-doctor-blog-editor',
  imports: [
    PortalPage,
    FormField,
    ImageField,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSlideToggleModule,
    RouterLink,
    Skeleton,
    EmptyState,
    LucideArrowLeft,
  ],
  template: `
    <app-portal-page [title]="isNew() ? 'New post' : 'Edit post'">
      <a actions matButton routerLink="/doctor/content">
        <svg lucideArrowLeft matButtonIcon [size]="18" aria-hidden="true"></svg>All posts
      </a>
      @if (post.isLoading() && !post.hasValue()) {
        <app-skeleton label="Loading post" [rows]="8" />
      } @else if (!isNew() && !post.value()) {
        <app-empty-state framed title="Post not found" message="It may have been deleted." />
      } @else {
        <form class="panel" (submit)="save($event)" novalidate>
          <div class="app-form-grid">
            <mat-form-field>
              <mat-label>Title</mat-label>
              <input matInput [formField]="f.title" (blur)="suggestSlug()" />
              <mat-error>5 to 150 characters.</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Web address</mat-label>
              <input matInput [formField]="f.slug" />
              <mat-hint>/blog/{{ f.slug().value() || 'post-title' }}</mat-hint>
              <mat-error>Lowercase letters, numbers and hyphens.</mat-error>
            </mat-form-field>
            <app-image-field label="Cover image (optional)" target="blog" [(url)]="cover" />
            <mat-form-field>
              <mat-label>Summary (optional)</mat-label>
              <textarea matInput rows="2" [formField]="f.excerpt"></textarea>
              <mat-hint>One or two sentences for the blog list and search results.</mat-hint>
              <mat-error>Up to 300 characters.</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Tags (optional)</mat-label>
              <input matInput [formField]="f.tags" placeholder="Diet, Winter, Panchakarma" />
              <mat-hint>Separate with commas; up to 8.</mat-hint>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Article</mat-label>
              <textarea matInput rows="18" [formField]="f.details"></textarea>
              <mat-hint>Leave a blank line between paragraphs.</mat-hint>
              <mat-hint align="end">{{ f.details().value().length }} / 20000</mat-hint>
              <mat-error>Write at least 200 characters (up to 20000).</mat-error>
            </mat-form-field>
            <mat-slide-toggle [formField]="f.published">Published on the website</mat-slide-toggle>
          </div>
          @if (error()) {
            <p class="m-0 text-sm text-error" role="alert">{{ error() }}</p>
          }
          <div class="actions">
            @if (!isNew()) {
              <button matButton type="button" class="danger" (click)="remove()">Delete</button>
            }
            <span class="flex-1"></span>
            <button matButton="filled" type="submit" [disabled]="f().submitting()">
              {{ f().submitting() ? 'Saving…' : 'Save' }}
            </button>
          </div>
        </form>
      }
    </app-portal-page>
  `,
  styles: `
    .panel {
      display: grid;
      gap: 1rem;
      padding: 1.5rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
    }
    .danger {
      color: var(--mat-sys-error);
    }
  `,
})
export class DoctorBlogEditorPage {
  /** Route param: a post id, or `new`. */
  readonly id = input.required<string>();

  private readonly ws = inject(DoctorWorkspace);
  private readonly data = inject(FirestoreData);
  private readonly toast = inject(Toast);
  private readonly confirm = inject(Confirm);
  private readonly router = inject(Router);

  protected readonly isNew = computed(() => this.id() === 'new');
  protected readonly cover = signal<string | null>(null);
  protected readonly error = signal('');

  protected readonly post = resource({
    params: () => (this.isNew() ? undefined : this.id()),
    loader: ({ params }) => this.data.get<Blog>(`blogs/${params}`),
  });

  private readonly model = signal<Model>({
    title: '',
    slug: '',
    excerpt: '',
    tags: '',
    details: '',
    published: false,
  });
  protected readonly f = form(this.model, (p) => {
    required(p.title);
    minLength(p.title, 5);
    maxLength(p.title, 150);
    required(p.slug);
    pattern(p.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    maxLength(p.slug, 100);
    maxLength(p.excerpt, 300);
    maxLength(p.tags, 200);
    required(p.details);
    minLength(p.details, 200);
    maxLength(p.details, 20000);
  });

  constructor() {
    effect(() => {
      const b = valueOf(this.post);
      if (!b) return;
      this.model.set({
        title: b.title ?? '',
        slug: b.slug ?? slugify(b.title ?? ''),
        excerpt: b.excerpt ?? '',
        tags: (b.tags ?? []).join(', '),
        details: (b.details ?? '').replace(/<[^>]*>/g, ''),
        published: !!b.status,
      });
      this.cover.set(b.coverImageUrl ?? null);
    });
  }

  protected suggestSlug(): void {
    const m = this.model();
    if (!m.slug && m.title) this.model.set({ ...m, slug: slugify(m.title) });
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set('');
    const m0 = this.model();
    if (m0.slug) this.model.set({ ...m0, slug: slugify(m0.slug) });
    await submit(this.f, async () => {
      const m = this.model();
      const others = await this.data.list<{ id: string }>('blogs', {
        where: [
          ['slug', '==', m.slug],
          ['status', '==', true],
        ],
        limit: 2,
      });
      if (others.some((o) => o.id !== this.id())) {
        this.error.set('Another post already uses that web address. Choose another.');
        return;
      }
      const tags = [
        ...new Set(
          m.tags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
        ),
      ].slice(0, 8);
      const body = {
        title: m.title.trim(),
        slug: m.slug,
        excerpt: m.excerpt.trim() || null,
        tags,
        details: m.details.trim(),
        coverImageUrl: this.cover(),
        status: m.published,
      };
      try {
        if (this.isNew()) {
          const id = await this.data.create('blogs', {
            ...body,
            authorUid: this.ws.uid(),
            // The website lists posts by `createdDate` (legacy field).
            createdDate: this.data.now(),
          });
          this.toast.ok('Post saved.');
          await this.router.navigate(['/doctor/content/blog', id], { replaceUrl: true });
        } else {
          await this.data.update(`blogs/${this.id()}`, body);
          this.post.reload();
          this.toast.ok('Post saved.');
        }
      } catch {
        this.error.set('The post could not be saved. Please try again.');
      }
    });
  }

  protected async remove(): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Delete this post?',
      message:
        'It is removed from the website and cannot be recovered. To keep it, unpublish instead.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    try {
      await this.data.remove(`blogs/${this.id()}`);
      this.toast.ok('Post deleted.');
      await this.router.navigateByUrl('/doctor/content');
    } catch (err) {
      this.toast.error(err);
    }
  }
}
