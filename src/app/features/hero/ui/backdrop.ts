import { Component, input } from '@angular/core';
import { ResponsiveImage } from '../../../shared/ui/responsive-image';

export type BackdropName =
  'about-bg' | 'treatments-bg' | 'clinic-bg' | 'testimonial-bg' | 'feedback-bg' | 'home-bg';

/**
 * Decorative textured background (the paper/botanical artwork from the original
 * site) behind a full-width band. Place it as the first child of a host with
 * `relative isolate overflow-hidden`.
 * - lazy-loaded, responsive AVIF/WebP, `alt=""` (purely decorative);
 * - a cream wash keeps body text at WCAG AA contrast; raise `wash` for busy art;
 * - scaled 8% from the top-left so the generator's corner mark (bottom-right) is cropped.
 */
@Component({
  selector: 'app-backdrop',
  imports: [ResponsiveImage],
  template: `
    <app-image
      [name]="name()"
      alt=""
      [sizes]="frame() ? '(min-width: 768px) 0px, 100vw' : sizes()"
      class="art"
      [class.mirror]="mirror()"
      [class.framed]="frame()"
    />
    @if (frame()) {
      <app-image [name]="name()" alt="" [sizes]="halfSizes" class="half left" />
      <app-image [name]="name()" alt="" [sizes]="halfSizes" class="half right" />
    }
    <div class="wash" [style.--wash]="wash()" [style.--wash-sm]="mobileWash() ?? wash()"></div>
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      z-index: -1;
      overflow: hidden;
      pointer-events: none;
    }
    .art {
      position: absolute;
      inset: 0;
      transform: scale(1.08);
      transform-origin: top left;
      --app-image-fit: cover;
    }
    /* Flipped horizontally. Origin x = 1/2.08 keeps the right edge flush and pushes
       8% past the left edge, so the (now bottom-left) corner mark stays cropped. */
    .art.mirror {
      transform: scale(-1.08, 1.08);
      transform-origin: 48.077% 0;
    }
    /* Frame mode (md+): photo-left art on both edges, mirrored on the right, so a
       centred section is framed symmetrically and the paper sits behind the content. */
    .half {
      display: none;
      position: absolute;
      top: 0;
      bottom: 0;
      width: 50%;
      --app-image-fit: cover;
      --app-image-position: left center;
    }
    .half.left {
      left: 0;
    }
    .half.right {
      right: 0;
      transform: scaleX(-1);
    }
    @media (min-width: 768px) {
      .art.framed {
        display: none;
      }
      .half {
        display: block;
      }
    }
    .wash {
      position: absolute;
      inset: 0;
      background: var(--app-cream);
      opacity: var(--wash-sm);
    }
    @media (min-width: 768px) {
      .wash {
        opacity: var(--wash);
      }
    }
  `,
  host: { 'aria-hidden': 'true' },
})
export class Backdrop {
  readonly name = input.required<BackdropName>();
  /** 0–1 opacity of the cream layer over the art. */
  readonly wash = input(0.25);
  /** Wash below 768px, where text spans the full width (defaults to `wash`). */
  readonly mobileWash = input<number>();
  readonly sizes = input('100vw');
  /** Flip horizontally, e.g. to move a busy photo away from left-aligned text. */
  readonly mirror = input(false);
  /**
   * md+: show the art on both edges (left as-is, right mirrored), each cropped to its
   * left part. For artwork that is a photo on one side fading to paper, behind centred content.
   */
  readonly frame = input(false);
  protected readonly halfSizes = '(min-width: 768px) 60vw, 0px';
}
