import { Component, computed, input } from '@angular/core';
import manifest from '../../../../public/images/manifest.json';

type ImageName = keyof typeof manifest;

/**
 * `<picture>` with AVIF + WebP at the widths produced by `npm run images`.
 * Width/height come from the manifest, so layout never shifts (CLS).
 * Set `priority` on the LCP image only (hero); everything else lazy-loads.
 */
@Component({
  selector: 'app-image',
  template: `
    <picture>
      <source type="image/avif" [attr.srcset]="srcset('avif')" [attr.sizes]="sizes()" />
      <img
        [src]="fallback()"
        [attr.srcset]="srcset('webp')"
        [attr.sizes]="sizes()"
        [alt]="alt()"
        [width]="meta().width"
        [height]="meta().height"
        [attr.loading]="priority() ? 'eager' : 'lazy'"
        [attr.fetchpriority]="priority() ? 'high' : null"
        decoding="async"
      />
    </picture>
  `,
  styles: `
    :host {
      display: block;
    }
    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: var(--app-image-fit, cover);
      object-position: var(--app-image-position, center);
    }
  `,
})
export class ResponsiveImage {
  readonly name = input.required<ImageName>();
  /** Empty string for decorative images. */
  readonly alt = input.required<string>();
  readonly sizes = input('100vw');
  readonly priority = input(false);

  protected readonly meta = computed(() => manifest[this.name()]);
  protected readonly fallback = computed(() => {
    const widths = this.meta().widths;
    return `/images/${this.name()}-${widths[Math.min(1, widths.length - 1)]}.webp`;
  });

  protected srcset(ext: 'avif' | 'webp'): string {
    return this.meta()
      .widths.map((w) => `/images/${this.name()}-${w}.${ext} ${w}w`)
      .join(', ');
  }
}
