import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideCalendarCheck, LucideMessageCircle, LucidePhone } from '@lucide/angular';
import { HeroData } from '../data/hero-data';
import { telUrl, whatsappUrl } from '../../../data/site-content';

/** Mobile: fixed Call / WhatsApp / Book bar. Desktop: floating WhatsApp button. */
@Component({
  selector: 'app-contact-bar',
  imports: [RouterLink, LucidePhone, LucideMessageCircle, LucideCalendarCheck],
  template: `
    <!-- One landmark for both: phone bar (mobile) and floating WhatsApp (desktop); both are fixed. -->
    <nav aria-label="Quick contact">
      <div class="bar">
        <a [href]="tel()"><svg lucidePhone [size]="20" aria-hidden="true"></svg>Call</a>
        <a [href]="wa()" target="_blank" rel="noopener">
          <svg lucideMessageCircle [size]="20" aria-hidden="true"></svg>WhatsApp
        </a>
        <a routerLink="/patient" class="book"
          ><svg lucideCalendarCheck [size]="20" aria-hidden="true"></svg>Book</a
        >
      </div>
      <a
        [href]="wa()"
        target="_blank"
        rel="noopener"
        class="fab"
        aria-label="Chat on WhatsApp (opens in a new tab)"
      >
        <svg lucideMessageCircle [size]="26" aria-hidden="true"></svg>
      </a>
    </nav>
  `,
  styles: `
    .bar {
      position: fixed;
      inset: auto 0 0 0;
      z-index: 30;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      padding-bottom: env(safe-area-inset-bottom);
      background: var(--app-cream);
      border-top: 1px solid var(--mat-sys-outline-variant);
      box-shadow: 0 -4px 16px rgb(62 64 52 / 8%);
    }
    .bar a {
      display: grid;
      justify-items: center;
      gap: 2px;
      padding: 0.6rem 0.25rem;
      font-size: 0.8rem;
      font-weight: 700;
      color: var(--app-olive-dark);
      text-decoration: none;
    }
    .bar a.book {
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
    }
    .fab {
      display: none;
      position: fixed;
      right: 1.5rem;
      bottom: 1.5rem;
      z-index: 30;
      place-items: center;
      width: 3.5rem;
      height: 3.5rem;
      border-radius: 999px;
      background: #1f7a4d; /* WhatsApp-like green, 5.6:1 with white */
      color: #fff;
      box-shadow: var(--app-shadow-2);
      transition: transform var(--app-duration-short) var(--app-ease-standard);
    }
    /* Component styles outrank utility classes, so breakpoints live here. */
    @media (min-width: 768px) {
      .bar {
        display: none;
      }
      .fab {
        display: grid;
      }
    }
    .fab:hover {
      transform: scale(1.06);
    }
  `,
})
export class ContactBar {
  private readonly s = inject(HeroData).settings;
  protected tel = () => telUrl(this.s().phone);
  protected wa = () => whatsappUrl(this.s().whatsapp);
}
