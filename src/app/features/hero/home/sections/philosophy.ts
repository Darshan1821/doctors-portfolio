import { Component } from '@angular/core';
import { RevealDirective } from '../../../../shared/motion/reveal.directive';
import { ResponsiveImage } from '../../../../shared/ui/responsive-image';

@Component({
  selector: 'app-philosophy',
  imports: [RevealDirective, ResponsiveImage],
  template: `
    <section
      class="relative isolate overflow-hidden bg-olive-dark py-20 text-cream"
      aria-labelledby="philosophy-title"
    >
      <app-image name="treatments-bg" alt="" class="absolute inset-0 -z-10 opacity-10" />
      <div appReveal class="mx-auto grid max-w-3xl justify-items-center gap-5 px-4 text-center">
        <h2 id="philosophy-title" class="sr-only">Our approach</h2>
        <p lang="sa" class="m-0 font-display text-3xl italic text-gold md:text-4xl">
          “रोगो नास्ति केवलं नाम — रोगी अस्ति”
        </p>
        <p class="m-0 text-sm uppercase tracking-[0.2em] opacity-80">
          In Ayurveda, the patient is treated, not just the disease
        </p>
        <p class="m-0 text-lg leading-relaxed opacity-95">
          Healing begins with <em>Darshana</em>, <em>Sparshana</em> and <em>Prashna</em>
          (observation, touch and conversation), and treatment flows from a precise reading of your
          <em>Prakriti</em>, <em>Vikriti</em> and <em>Agni</em>. Every therapy is chosen to restore
          the balance of Dosha, Dhatu and Mala and to rekindle your natural health.
        </p>
      </div>
    </section>
  `,
})
export class Philosophy {}
