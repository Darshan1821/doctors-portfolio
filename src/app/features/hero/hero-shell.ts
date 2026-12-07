import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { HeroData } from './data/hero-data';
import { ContactBar } from './layout/contact-bar';
import { SiteFooter } from './layout/site-footer';
import { SiteHeader } from './layout/site-header';

/** Public site layout: announcement, header, page, footer, quick-contact bar. */
@Component({
  selector: 'app-hero-shell',
  imports: [RouterOutlet, SiteHeader, SiteFooter, ContactBar],
  template: `
    <a class="skip-link" href="#main">Skip to content</a>
    @if (announcement(); as a) {
      <p class="m-0 bg-olive-dark px-4 py-2 text-center text-sm text-cream">{{ a }}</p>
    }
    <app-site-header />
    <main id="main" tabindex="-1" class="min-h-[60vh] outline-none">
      <router-outlet />
    </main>
    <app-site-footer class="pb-16 md:pb-0" />
    <app-contact-bar />
  `,
  styles: `
    .skip-link {
      position: absolute;
      left: -999px;
      top: 0;
      z-index: 40;
      padding: 0.75rem 1rem;
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
    }
    .skip-link:focus {
      left: 0.5rem;
      top: 0.5rem;
    }
  `,
})
export class HeroShell {
  private readonly settings = inject(HeroData).settings;
  protected readonly announcement = () => {
    const a = this.settings().announcement;
    return a?.active && a.text ? a.text : undefined;
  };
}
