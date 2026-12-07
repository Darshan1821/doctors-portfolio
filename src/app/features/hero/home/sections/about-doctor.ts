import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { doctorDisplayName, doctorSlug } from '../../../../data/models';
import { RevealDirective } from '../../../../shared/motion/reveal.directive';
import { ResponsiveImage } from '../../../../shared/ui/responsive-image';
import { HeroData, doctorBio, doctorFocus, doctorLocalPhoto } from '../../data/hero-data';

import { Backdrop } from '../../ui/backdrop';
@Component({
  selector: 'app-about-doctor',
  imports: [Backdrop, MatButtonModule, RouterLink, RevealDirective, ResponsiveImage],
  template: `
    <app-backdrop name="about-bg" [wash]="0.15" />
    @if (doctor(); as d) {
      <section
        id="about"
        class="mx-auto max-w-6xl scroll-mt-24 px-4 py-20"
        aria-labelledby="about-title"
      >
        <div class="grid items-center gap-12 md:grid-cols-[0.9fr_1.1fr]">
          <div appReveal class="relative mx-auto w-full max-w-sm">
            <div class="absolute -inset-3 -z-10 rotate-2 rounded-lg bg-sand-light"></div>
            @if (photo(); as p) {
              <app-image
                [name]="p"
                [alt]="name()"
                sizes="(min-width: 768px) 384px, 90vw"
                class="aspect-[4/5] overflow-hidden rounded-lg shadow-soft-lg"
              />
            }
          </div>
          <div appReveal [revealDelay]="120" class="grid gap-5">
            <p class="m-0 text-xs font-bold uppercase tracking-[0.2em] text-gold-text">
              About the doctor
            </p>
            <h2 id="about-title" class="m-0 text-4xl italic md:text-5xl">{{ name() }}</h2>
            @if (d.designation) {
              <p class="m-0 text-lg text-ink-soft">{{ d.designation }}</p>
            }
            @if (bio()) {
              <p class="m-0 text-lg leading-relaxed">{{ bio() }}</p>
            }
            @if (focus().length || d.specializations?.length) {
              <ul class="m-0 flex list-none flex-wrap gap-3 p-0" aria-label="Areas of focus">
                @for (f of focus(); track f.label) {
                  <li
                    class="flex items-center gap-2 rounded-full border border-outline-variant bg-white py-1 pl-1 pr-4 text-sm font-bold"
                  >
                    <app-image
                      [name]="f.image"
                      alt=""
                      sizes="40px"
                      class="h-9 w-9 overflow-hidden rounded-full bg-cream [--app-image-fit:contain]"
                    />
                    {{ f.label }}
                  </li>
                }
                @for (sp of extraSpecs(); track sp) {
                  <li
                    class="rounded-full border border-outline-variant bg-white px-4 py-2 text-sm font-bold"
                  >
                    {{ sp }}
                  </li>
                }
              </ul>
            }
            <div class="flex flex-wrap gap-3 pt-2">
              <a matButton="filled" [routerLink]="['/doctors', slug()]">View full profile</a>
              <a matButton="outlined" [routerLink]="['/doctors', slug()]" fragment="ask"
                >Ask a question</a
              >
            </div>
          </div>
        </div>
      </section>
    }
  `,
  host: { class: 'relative isolate block overflow-hidden' },
})
export class AboutDoctor {
  protected readonly doctor = inject(HeroData).featuredDoctor;
  protected readonly name = computed(() =>
    this.doctor() ? doctorDisplayName(this.doctor()!) : '',
  );
  protected readonly slug = computed(() => (this.doctor() ? doctorSlug(this.doctor()!) : ''));
  protected readonly bio = computed(() => (this.doctor() ? doctorBio(this.doctor()!) : undefined));
  protected readonly photo = computed(() =>
    this.doctor() ? doctorLocalPhoto(this.doctor()!) : undefined,
  );
  protected readonly focus = computed(() => (this.doctor() ? doctorFocus(this.doctor()!) : []));
  /** Specializations not already shown as illustrated focus chips. */
  protected readonly extraSpecs = computed(() => {
    const shown = new Set(this.focus().map((f) => f.label.toLowerCase()));
    return (this.doctor()?.specializations ?? []).filter((s) => !shown.has(s.toLowerCase()));
  });
}
