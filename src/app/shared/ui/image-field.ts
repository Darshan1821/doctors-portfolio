import { Component, inject, input, model, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { LucideImageUp, LucideTrash2 } from '@lucide/angular';
import { cloudinaryUrl } from '../media/cloudinary';
import { WorkerApi } from '../../core/api/worker-api';
import {
  CloudinaryTarget,
  IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  uploadToCloudinary,
} from '../../core/api/cloudinary-upload';
import { errorMessage } from './toast';

/** Public catalogue image: signed upload to Cloudinary, preview, replace or remove. */
@Component({
  selector: 'app-image-field',
  imports: [MatButtonModule, LucideImageUp, LucideTrash2],
  template: `
    <div class="field" role="group" [attr.aria-label]="label()">
      <span class="label">{{ label() }}</span>
      <div class="row">
        @if (url(); as u) {
          <img [src]="preview(u)" alt="" class="thumb" width="96" height="72" />
        } @else {
          <span class="thumb empty" aria-hidden="true">No image</span>
        }
        <div class="flex flex-wrap gap-2">
          <button matButton="outlined" type="button" (click)="picker.click()" [disabled]="busy()">
            <svg lucideImageUp matButtonIcon [size]="18" aria-hidden="true"></svg>
            {{ busy() ? 'Uploading…' : url() ? 'Replace' : 'Upload' }}
          </button>
          @if (url()) {
            <button matButton type="button" (click)="url.set(null)" [disabled]="busy()">
              <svg lucideTrash2 matButtonIcon [size]="18" aria-hidden="true"></svg>Remove
            </button>
          }
        </div>
        <input
          #picker
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          hidden
          (change)="pick(picker)"
        />
      </div>
      <span class="hint">{{ hint() }}</span>
      @if (error()) {
        <span class="text-sm text-error" role="alert">{{ error() }}</span>
      }
    </div>
  `,
  styles: `
    .field {
      display: grid;
      gap: 0.5rem;
      margin-bottom: 1rem;
    }
    .label {
      font-weight: 700;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 1rem;
    }
    .thumb {
      width: 96px;
      height: 72px;
      border-radius: var(--app-radius-sm);
      object-fit: cover;
      background: var(--app-sand-light);
    }
    .empty {
      display: grid;
      place-items: center;
      font-size: 0.75rem;
      color: var(--app-ink-soft);
    }
    .hint {
      font-size: 0.8rem;
      color: var(--app-ink-soft);
    }
  `,
})
export class ImageField {
  readonly label = input.required<string>();
  readonly target = input.required<CloudinaryTarget>();
  readonly hint = input('JPEG, PNG or WebP, up to 5 MB. Shown on the public website.');
  readonly url = model<string | null>(null);

  private readonly api = inject(WorkerApi);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly preview = (u: string) => cloudinaryUrl(u, 192) ?? u;

  protected async pick(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.error.set('');
    if (!IMAGE_TYPES.includes(file.type))
      return this.error.set('Choose a JPEG, PNG or WebP image.');
    if (file.size > MAX_IMAGE_BYTES) return this.error.set('That image is larger than 5 MB.');
    this.busy.set(true);
    try {
      this.url.set(await uploadToCloudinary(this.api, file, this.target()));
    } catch (err) {
      this.error.set(errorMessage(err, 'The image could not be uploaded. Please try again.'));
    } finally {
      this.busy.set(false);
    }
  }
}
