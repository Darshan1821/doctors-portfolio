import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { LucideCalendarCheck, LucideMessageCircle } from '@lucide/angular';
import { ResponsiveImage } from '../../../../shared/ui/responsive-image';
import { HeroData } from '../../data/hero-data';
import { whatsappUrl } from '../../../../data/site-content';

/**
 * Home hero. Trust-first order: promise → actions → proof, with the Panchakarma mandala
 * as the visual anchor (above the text on phones, beside it on desktop). The lotus logo
 * appears once, in the header. The medallion's outer ring drifts slowly, only when the
 * user hasn't asked for reduced motion.
 */
@Component({
  selector: 'app-hero-banner',
  imports: [MatButtonModule, RouterLink, ResponsiveImage, LucideCalendarCheck, LucideMessageCircle],
  template: `
    <section class="relative isolate overflow-hidden" aria-labelledby="hero-title">
      <app-image name="home-bg" alt="" [priority]="true" class="absolute inset-0 -z-20" />
      <div
        class="absolute inset-0 -z-10 bg-gradient-to-b from-cream via-cream/90 to-cream/70 md:bg-gradient-to-r md:from-cream md:via-cream/85 md:to-cream/20"
      ></div>

      <div
        class="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-10 md:grid-cols-[1.2fr_1fr] md:pb-24 md:pt-20"
      >
        <div
          class="grid justify-items-center gap-6 text-center md:justify-items-start md:text-left"
        >
          <!-- Eyebrow: gold hairline · discipline (the lotus lives in the header only) -->
          <div class="lockup enter-fade-up">
            <span class="hairline" aria-hidden="true"></span>
            <p class="m-0 text-xs font-bold uppercase tracking-[0.25em] text-gold-text">
              Ayurveda · Panchakarma · Wellness
            </p>
          </div>

          <h1
            id="hero-title"
            class="m-0 max-w-[16ch] text-balance text-5xl italic leading-[1.05] md:text-7xl enter-fade-up"
          >
            {{ s().heroTitle }}
          </h1>
          <p class="m-0 max-w-xl text-pretty text-lg text-ink-soft md:text-xl enter-fade-up">
            {{ s().heroSubtitle }}
          </p>

          <div class="flex flex-wrap justify-center gap-3 md:justify-start enter-fade-up">
            <a matButton="filled" routerLink="/patient" class="!h-12 !px-6">
              <svg lucideCalendarCheck matButtonIcon [size]="18" aria-hidden="true"></svg>
              Book appointment
            </a>
            <a
              matButton="outlined"
              [href]="wa()"
              target="_blank"
              rel="noopener"
              class="!h-12 !bg-cream/70 !px-6"
            >
              <svg lucideMessageCircle matButtonIcon [size]="18" aria-hidden="true"></svg>
              Chat on WhatsApp
            </a>
          </div>

          @if (stats().length) {
            <dl class="stats enter-fade-up">
              @for (stat of stats(); track stat.label) {
                <div class="stat">
                  <dt class="order-2 text-sm text-ink-soft">{{ stat.label }}</dt>
                  <dd
                    class="order-1 m-0 font-display text-3xl font-semibold text-olive-dark md:text-4xl"
                  >
                    {{ stat.value }}
                  </dd>
                </div>
              }
            </dl>
          }
        </div>

        <!-- Medallion (decorative): Panchakarma mandala inside gold rings. Phones: above the text. -->
        <div class="medallion enter-fade-up" aria-hidden="true">
          <div class="ring-outer"></div>
          <div class="ring-inner"></div>
          <div class="disc">
            <app-image
              name="panchakarma"
              alt=""
              sizes="(min-width: 768px) 360px, 180px"
              class="mandala h-full w-full [--app-image-fit:contain]"
            />
          </div>
        </div>
      </div>
    </section>
  `,
  styles: `
    .lockup {
      display: flex;
      align-items: center;
      gap: 1rem;
    }
    .hairline {
      display: none;
      width: 2.5rem;
      height: 1px;
      background: var(--app-gold);
    }
    @media (min-width: 768px) {
      .hairline {
        display: block;
      }
    }

    .stats {
      margin: 0.5rem 0 0;
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: minmax(0, 1fr);
      width: 100%;
      border-top: 1px solid color-mix(in srgb, var(--app-gold) 45%, transparent);
      padding-top: 1.25rem;
    }
    .stat {
      display: grid;
      align-content: start;
      padding-inline: 0.5rem;
    }
    .stat + .stat {
      border-left: 1px solid color-mix(in srgb, var(--app-gold) 45%, transparent);
    }
    @media (min-width: 768px) {
      .stats {
        width: auto;
        grid-auto-columns: auto;
        justify-content: start;
      }
      .stat {
        padding-inline: 0 2rem;
      }
      .stat + .stat {
        padding-left: 2rem;
      }
    }

    .medallion {
      position: relative;
      order: -1;
      width: min(70vw, 15rem);
      aspect-ratio: 1;
      justify-self: center;
      margin-bottom: -1.5rem;
    }
    @media (min-width: 768px) {
      .medallion {
        order: 0;
        width: min(100%, 26rem);
        margin-bottom: 0;
      }
    }
    .ring-outer,
    .ring-inner,
    .disc {
      position: absolute;
      border-radius: 50%;
    }
    .ring-outer {
      inset: 0;
      border: 1px dashed color-mix(in srgb, var(--app-gold) 70%, transparent);
    }
    .ring-inner {
      inset: 4%;
      border: 1px solid color-mix(in srgb, var(--app-gold) 55%, transparent);
    }
    .disc {
      inset: 9%;
      overflow: hidden;
      padding: 2%;
      background: radial-gradient(circle at 50% 40%, var(--app-cream), var(--app-sand-light) 75%);
      box-shadow:
        0 30px 60px -30px rgb(70 80 30 / 0.35),
        inset 0 0 0 1px color-mix(in srgb, var(--app-gold) 30%, transparent);
    }
    /* The artwork has wide margins (mandala ≈ 64% of its width); enlarge it to fill the disc. */
    .mandala {
      transform: scale(1.28);
    }
    @media (prefers-reduced-motion: no-preference) {
      .ring-outer {
        animation: hero-drift 90s linear infinite;
      }
    }
    @keyframes hero-drift {
      to {
        transform: rotate(360deg);
      }
    }
  `,
})
export class HeroBanner {
  private readonly data = inject(HeroData);
  protected readonly s = this.data.settings;
  private readonly clinics = this.data.clinics();
  protected readonly wa = computed(() => whatsappUrl(this.s().whatsapp));

  protected readonly stats = computed(() => {
    const d = this.data.featuredDoctor();
    const out: { label: string; value: string }[] = [];
    if (d?.experienceYears)
      out.push({ label: 'Years of practice', value: `${d.experienceYears}+` });
    if (d?.patientsTreated)
      out.push({
        label: 'Patients treated',
        value: `${d.patientsTreated.toLocaleString('en-IN')}+`,
      });
    const n = this.clinics.value()?.length;
    if (n) out.push({ label: n === 1 ? 'Clinic in Rajkot' : 'Clinics in Rajkot', value: `${n}` });
    return out;
  });
}
