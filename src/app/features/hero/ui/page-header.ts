import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Backdrop, BackdropName } from './backdrop';

export interface Crumb {
  label: string;
  link?: string;
}

/**
 * Inner-page title band with breadcrumbs and a textured background
 * (BreadcrumbList JSON-LD is added by the page).
 */
@Component({
  selector: 'app-page-header',
  imports: [RouterLink, Backdrop],
  template: `
    <app-backdrop
      [name]="background()"
      [wash]="wash()"
      [mirror]="background() === 'clinic-bg'"
      [mobileWash]="background() === 'clinic-bg' ? 0.8 : undefined"
    />
    <div class="mx-auto max-w-6xl px-4 pb-12 pt-10 md:pb-16 md:pt-16">
      @if (crumbs().length) {
        <nav aria-label="Breadcrumb" class="mb-4 text-sm">
          <ol class="m-0 flex list-none flex-wrap items-center gap-1 p-0 text-ink-soft">
            @for (c of crumbs(); track c.label; let last = $last) {
              <li class="flex items-center gap-1">
                @if (c.link && !last) {
                  <a
                    [routerLink]="c.link"
                    class="-my-2.5 inline-flex min-h-11 items-center text-ink-soft hover:text-olive-dark"
                    >{{ c.label }}</a
                  >
                  <span aria-hidden="true">/</span>
                } @else {
                  <span aria-current="page" class="font-semibold text-ink">{{ c.label }}</span>
                }
              </li>
            }
          </ol>
        </nav>
      }
      @if (eyebrow()) {
        <p class="m-0 text-xs font-bold uppercase tracking-[0.2em] text-gold-text">
          {{ eyebrow() }}
        </p>
      }
      <h1 class="m-0 mt-2 max-w-3xl text-4xl italic leading-tight md:text-5xl enter-fade-up">
        {{ title() }}
      </h1>
      @if (lead()) {
        <p class="mt-4 max-w-2xl text-lg text-ink-soft enter-fade-up">{{ lead() }}</p>
      }
      <ng-content />
    </div>
  `,
  host: { class: 'relative isolate block overflow-hidden border-b border-outline-variant' },
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly eyebrow = input<string>();
  readonly lead = input<string>();
  readonly crumbs = input<Crumb[]>([]);
  /** Textured artwork behind the band (from the original site). */
  readonly background = input<BackdropName>('about-bg');
  /** The clinic artwork's photo is mirrored to the right (away from the title) and softened. */
  protected readonly wash = computed(() => (this.background() === 'clinic-bg' ? 0.3 : 0.1));
}
