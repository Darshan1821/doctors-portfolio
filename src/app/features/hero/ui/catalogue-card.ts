import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideArrowRight } from '@lucide/angular';
import { cloudinarySrcset, cloudinaryUrl } from '../../../shared/media/cloudinary';

/** Card for a treatment category or a treatment: image, name, short text, link. */
@Component({
  selector: 'app-catalogue-card',
  imports: [RouterLink, LucideArrowRight],
  template: `
    <a
      [routerLink]="link()"
      class="group flex h-full flex-col overflow-hidden rounded-lg bg-white text-ink no-underline shadow-soft transition duration-300 hover:-translate-y-1 hover:shadow-soft-lg"
    >
      @if (imageUrl()) {
        <div class="aspect-[16/10] bg-cream">
          <img
            [src]="src()"
            [attr.srcset]="srcset()"
            sizes="(min-width: 1024px) 360px, (min-width: 640px) 45vw, 92vw"
            alt=""
            width="480"
            height="300"
            loading="lazy"
            decoding="async"
            class="h-full w-full object-contain p-4 transition duration-500 group-hover:scale-[1.03]"
          />
        </div>
      }
      <div class="flex flex-1 flex-col gap-2 p-5">
        <h3 class="m-0 text-xl leading-snug">{{ name() }}</h3>
        @if (details()) {
          <p class="m-0 line-clamp-3 text-sm text-ink-soft">{{ details() }}</p>
        }
        <span class="mt-auto inline-flex items-center gap-1 pt-2 text-sm font-bold text-olive-dark">
          {{ cta() }}
          <svg
            lucideArrowRight
            [size]="16"
            aria-hidden="true"
            class="transition-transform group-hover:translate-x-1"
          ></svg>
        </span>
      </div>
    </a>
  `,
  host: { class: 'block h-full' },
})
export class CatalogueCard {
  readonly name = input.required<string>();
  readonly link = input.required<string | string[]>();
  readonly details = input<string>();
  readonly imageUrl = input<string>();
  readonly cta = input('Learn more');

  protected readonly src = computed(() => cloudinaryUrl(this.imageUrl(), 480));
  protected readonly srcset = computed(() => cloudinarySrcset(this.imageUrl(), [360, 480, 720]));
}
