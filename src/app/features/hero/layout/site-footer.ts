import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideMessageCircle, LucidePhone } from '@lucide/angular';
import { HeroData } from '../data/hero-data';
import { telUrl, whatsappUrl } from '../../../data/site-content';
import { SocialLinks } from '../ui/social-links';
import { heroNav } from './nav-items';

@Component({
  selector: 'app-site-footer',
  host: { role: 'contentinfo' },
  imports: [RouterLink, SocialLinks, LucidePhone, LucideMessageCircle],
  template: `
    <div class="mx-auto grid max-w-6xl gap-10 px-4 py-14 md:grid-cols-[1.4fr_1fr_1.2fr_1fr]">
      <div class="grid content-start gap-4">
        <p class="m-0 font-display text-3xl italic">Dr. Shreya Patel</p>
        <p class="m-0 max-w-xs opacity-85">
          Authentic Ayurveda and classical Panchakarma in Rajkot, rooted in the principle that the
          patient is treated, not just the disease.
        </p>
        <app-social-links [instagram]="s().socials.instagram" [linkedin]="s().socials.linkedin" />
      </div>

      <nav aria-label="Footer">
        <h2 class="footer-h">Explore</h2>
        <ul class="footer-list">
          <li><a routerLink="/">Home</a></li>
          @for (item of nav(); track item.link) {
            <li>
              <a [routerLink]="item.link">{{ item.label }}</a>
            </li>
          }
          @if (testimonials.value()?.length) {
            <li><a routerLink="/testimonials">Testimonials</a></li>
          }
          <li><a routerLink="/prakriti">Prakriti quiz</a></li>
        </ul>
      </nav>

      <div>
        <h2 class="footer-h">Clinics</h2>
        <ul class="footer-list">
          @for (c of clinics.value(); track c.id) {
            <li>
              <a routerLink="/clinics" [fragment]="c.id">{{ c.name }}</a>
            </li>
          }
        </ul>
      </div>

      <div>
        <h2 class="footer-h">Get in touch</h2>
        <ul class="footer-list">
          <li>
            <a [href]="tel(s().phone)" class="inline-flex items-center gap-2">
              <svg lucidePhone [size]="16" aria-hidden="true"></svg>{{ s().phone }}
            </a>
          </li>
          <li>
            <a
              [href]="wa(s().whatsapp)"
              target="_blank"
              rel="noopener"
              class="inline-flex items-center gap-2"
            >
              <svg lucideMessageCircle [size]="16" aria-hidden="true"></svg>WhatsApp
            </a>
          </li>
          @if (s().email) {
            <li>
              <a [href]="'mailto:' + s().email">{{ s().email }}</a>
            </li>
          }
        </ul>
      </div>
    </div>
    <div class="border-t border-white/15">
      <div
        class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-sm opacity-85"
      >
        <p class="m-0">© {{ year }} Dr. Shreya Patel. Ayurveda for everyday wellbeing.</p>
        <p class="m-0 flex gap-4">
          <a routerLink="/privacy">Privacy</a>
          <a routerLink="/terms">Terms</a>
          <a routerLink="/patient">Patient login</a>
          <a routerLink="/doctor">For doctors</a>
        </p>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      background: var(--app-olive-dark);
      color: var(--app-cream);
    }
    a {
      color: inherit;
      text-decoration: none;
    }
    /* 44px tap rows (link text stays the same visual size). */
    .footer-list a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
    }
    a:hover {
      text-decoration: underline;
      text-underline-offset: 4px;
    }
    .footer-h {
      margin: 0 0 1rem;
      font-family: var(--app-font-body);
      font-size: 0.8rem;
      font-weight: 700;
      letter-spacing: 0.18em;
      text-transform: uppercase;
      color: var(--app-gold-on-dark);
    }
    .footer-list {
      display: grid;
      gap: 0;
      margin: 0;
      padding: 0;
      list-style: none;
    }
  `,
})
export class SiteFooter {
  private readonly data = inject(HeroData);
  protected readonly s = this.data.settings;
  protected readonly clinics = this.data.clinics();
  protected readonly nav = heroNav();
  protected readonly testimonials = this.data.testimonials();
  protected readonly year = new Date().getFullYear();
  protected readonly tel = telUrl;
  protected readonly wa = (n: string) => whatsappUrl(n);
}
