import { Component, ElementRef, Injector, afterNextRender, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { LucideMenu, LucideX } from '@lucide/angular';
import { ResponsiveImage } from '../../../shared/ui/responsive-image';
import { heroNav } from './nav-items';

@Component({
  selector: 'app-site-header',
  imports: [RouterLink, RouterLinkActive, MatButtonModule, ResponsiveImage, LucideMenu, LucideX],
  template: `
    <div class="mx-auto flex max-w-6xl items-center gap-4 px-4 py-2">
      <a routerLink="/" class="flex items-center gap-3 no-underline" (click)="close()">
        <app-image
          name="logo-mark"
          alt=""
          class="h-11 w-14 [--app-image-fit:contain]"
          sizes="56px"
        />
        <span class="grid leading-tight">
          <span class="font-display text-xl font-semibold text-olive-dark">Dr. Shreya Patel</span>
          <span class="text-xs font-bold uppercase tracking-[0.18em] text-gold-text">Ayurveda</span>
        </span>
      </a>

      <nav aria-label="Main" class="ml-auto hidden items-center gap-1 lg:flex">
        @for (item of nav(); track item.link) {
          <a
            [routerLink]="item.link"
            routerLinkActive="active"
            ariaCurrentWhenActive="page"
            class="nav-link"
            >{{ item.label }}</a
          >
        }
      </nav>
      <a
        matButton="filled"
        routerLink="/patient"
        class="!hidden sm:!inline-flex lg:ml-3 max-lg:ml-auto"
      >
        Book appointment
      </a>

      <button
        matIconButton
        type="button"
        class="lg:!hidden max-sm:!ml-auto"
        [attr.aria-expanded]="open()"
        aria-controls="mobile-nav"
        [attr.aria-label]="open() ? 'Close menu' : 'Open menu'"
        (click)="toggle()"
      >
        @if (open()) {
          <svg lucideX aria-hidden="true"></svg>
        } @else {
          <svg lucideMenu aria-hidden="true"></svg>
        }
      </button>
    </div>

    @if (open()) {
      <nav
        id="mobile-nav"
        aria-label="Main"
        class="border-t border-outline-variant bg-cream px-4 pb-6 pt-2 lg:hidden"
        animate.enter="menu-enter"
        animate.leave="menu-leave"
      >
        <ul class="m-0 grid list-none gap-1 p-0">
          @for (item of nav(); track item.link) {
            <li>
              <a
                [routerLink]="item.link"
                routerLinkActive="active"
                ariaCurrentWhenActive="page"
                class="nav-link block !py-3 text-lg"
                (click)="close()"
                >{{ item.label }}</a
              >
            </li>
          }
        </ul>
        <a matButton="filled" routerLink="/patient" class="mt-4 w-full" (click)="close()"
          >Book appointment</a
        >
      </nav>
    }
  `,
  styles: `
    :host {
      position: sticky;
      top: 0;
      z-index: 30;
      display: block;
      background: color-mix(in srgb, var(--app-cream) 88%, transparent);
      backdrop-filter: blur(10px);
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    .nav-link {
      display: flex;
      align-items: center;
      min-height: 44px;
      padding: 0 0.75rem;
      border-radius: var(--app-radius-sm);
      color: var(--app-ink);
      font-weight: 600;
      text-decoration: none;
      transition: background var(--app-duration-short);
    }
    .nav-link:hover {
      background: var(--app-sand-light);
    }
    .nav-link.active {
      color: var(--app-olive-dark);
      text-decoration: underline;
      text-decoration-color: var(--app-gold);
      text-decoration-thickness: 2px;
      text-underline-offset: 6px;
    }
    .menu-enter {
      animation: app-fade-up var(--app-duration-medium) var(--app-ease-emphasized);
    }
    .menu-leave {
      animation: app-fade-out var(--app-duration-short) var(--app-ease-standard);
    }
  `,
  host: { role: 'banner', '(keydown.escape)': 'escape()' },
})
export class SiteHeader {
  protected readonly nav = heroNav();
  protected readonly open = signal(false);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected toggle(): void {
    this.open.update((o) => !o);
    if (this.open()) {
      // Move focus into the menu so keyboard users land there and Escape works.
      afterNextRender(
        () => this.host.nativeElement.querySelector<HTMLElement>('#mobile-nav a')?.focus(),
        { injector: this.injector },
      );
    }
  }

  protected escape(): void {
    if (!this.open()) return;
    this.close();
    this.host.nativeElement.querySelector<HTMLElement>('[aria-controls="mobile-nav"]')?.focus();
  }

  protected close(): void {
    this.open.set(false);
  }
}
