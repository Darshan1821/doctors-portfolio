import { Component, input } from '@angular/core';

/** Page title, one-line purpose and an actions slot (`[actions]`), shared by the admin and doctor pages. */
@Component({
  selector: 'app-portal-page',
  // `title` is an input; drop the native attribute so hovering shows no browser tooltip.
  host: { '[attr.title]': 'null' },
  template: `
    <header class="head">
      <div class="grid gap-1">
        <h1 class="m-0 text-3xl italic md:text-4xl">{{ title() }}</h1>
        @if (description()) {
          <p class="m-0 max-w-[65ch] text-ink-soft">{{ description() }}</p>
        }
      </div>
      <div class="actions"><ng-content select="[actions]" /></div>
    </header>
    <ng-content />
  `,
  styles: `
    :host {
      display: grid;
      gap: 1.5rem;
      max-width: 72rem;
      margin-inline: auto;
      padding: 1.5rem 1rem 4rem;
    }
    @media (min-width: 768px) {
      :host {
        padding: 2rem 2rem 4rem;
      }
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 1rem;
    }
    .actions:empty {
      display: none;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
  `,
})
export class PortalPage {
  readonly title = input.required<string>();
  readonly description = input<string>();
}
