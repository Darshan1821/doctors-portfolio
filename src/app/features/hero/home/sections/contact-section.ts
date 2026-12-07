import { Component, computed, inject } from '@angular/core';
import { LucideMapPin, LucideMessageCircle, LucidePhone } from '@lucide/angular';
import { RevealDirective } from '../../../../shared/motion/reveal.directive';
import { SectionHeading } from '../../../../shared/ui/section-heading';
import { HeroData } from '../../data/hero-data';
import { telUrl, whatsappUrl } from '../../../../data/site-content';
import { ContactForm } from '../../ui/contact-form';

import { Backdrop } from '../../ui/backdrop';
@Component({
  selector: 'app-contact-section',
  imports: [
    Backdrop,
    RevealDirective,
    SectionHeading,
    ContactForm,
    LucidePhone,
    LucideMessageCircle,
    LucideMapPin,
  ],
  template: `
    <app-backdrop name="feedback-bg" [wash]="0.2" />
    <section
      id="contact"
      class="mx-auto max-w-6xl scroll-mt-24 px-4 py-20"
      aria-labelledby="contact-title"
    >
      <app-section-heading
        eyebrow="We're here to help"
        title="Contact us"
        headingId="contact-title"
        subtitle="Questions about a treatment or your first visit? Send a message or reach us directly."
      />
      <div class="grid gap-10 md:grid-cols-[1fr_1.4fr]">
        <ul appReveal class="m-0 grid list-none content-start gap-4 p-0">
          <li>
            <a [href]="tel()" class="channel">
              <svg lucidePhone [size]="22" aria-hidden="true"></svg>
              <span><strong>Call</strong><br />{{ s().phone }}</span>
            </a>
          </li>
          <li>
            <a [href]="wa()" target="_blank" rel="noopener" class="channel">
              <svg lucideMessageCircle [size]="22" aria-hidden="true"></svg>
              <span><strong>WhatsApp</strong><br />Usually replies within a few hours</span>
            </a>
          </li>
          @for (c of clinics.value(); track c.id) {
            <li class="channel !cursor-default">
              <svg lucideMapPin [size]="22" aria-hidden="true"></svg>
              <span
                ><strong>{{ c.name }}</strong
                ><br />{{ c.location.address }}</span
              >
            </li>
          }
        </ul>
        <div appReveal [revealDelay]="120" class="rounded-lg bg-white p-6 shadow-soft md:p-8">
          <app-contact-form />
        </div>
      </div>
    </section>
  `,
  styles: `
    .channel {
      display: flex;
      gap: 1rem;
      align-items: flex-start;
      padding: 1rem 1.25rem;
      border-radius: var(--app-radius-md);
      background: var(--app-sand-light);
      color: var(--app-ink);
      text-decoration: none;
      cursor: pointer;
    }
    .channel svg {
      flex-shrink: 0;
      margin-top: 2px;
      color: var(--app-olive-dark);
    }
    a.channel:hover {
      background: color-mix(in srgb, var(--app-sand-light) 70%, var(--app-sand));
    }
  `,
  host: { class: 'relative isolate block overflow-hidden' },
})
export class ContactSection {
  private readonly data = inject(HeroData);
  protected readonly s = this.data.settings;
  protected readonly clinics = this.data.clinics();
  protected readonly tel = computed(() => telUrl(this.s().phone));
  protected readonly wa = computed(() => whatsappUrl(this.s().whatsapp));
}
