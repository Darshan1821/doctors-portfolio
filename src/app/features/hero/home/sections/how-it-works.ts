import { Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { LucideCalendarCheck, LucideClipboardList, LucideStethoscope } from '@lucide/angular';
import { RevealDirective } from '../../../../shared/motion/reveal.directive';
import { SectionHeading } from '../../../../shared/ui/section-heading';

@Component({
  selector: 'app-how-it-works',
  imports: [
    MatButtonModule,
    RouterLink,
    RevealDirective,
    SectionHeading,
    LucideCalendarCheck,
    LucideStethoscope,
    LucideClipboardList,
  ],
  template: `
    <section class="mx-auto max-w-6xl px-4 py-20" aria-labelledby="steps-title">
      <app-section-heading
        eyebrow="Booking made simple"
        title="How it works"
        headingId="steps-title"
      />
      <ol class="m-0 grid list-none gap-6 p-0 md:grid-cols-3">
        <li appReveal class="step">
          <span class="num" aria-hidden="true">1</span>
          <svg lucideCalendarCheck [size]="28" class="text-olive" aria-hidden="true"></svg>
          <h3>Request a slot</h3>
          <p>Sign in with Google, choose a clinic, date and time that suit you.</p>
        </li>
        <li appReveal [revealDelay]="100" class="step">
          <span class="num" aria-hidden="true">2</span>
          <svg lucideStethoscope [size]="28" class="text-olive" aria-hidden="true"></svg>
          <h3>Get confirmation</h3>
          <p>The doctor confirms your request. Pay the consultation fee by UPI if asked.</p>
        </li>
        <li appReveal [revealDelay]="200" class="step">
          <span class="num" aria-hidden="true">3</span>
          <svg lucideClipboardList [size]="28" class="text-olive" aria-hidden="true"></svg>
          <h3>Visit and follow up</h3>
          <p>Your prescription and reports stay in your account, ready to view or print.</p>
        </li>
      </ol>
      <div class="mt-10 text-center">
        <a matButton="filled" routerLink="/patient">Book appointment</a>
      </div>
    </section>
  `,
  styles: `
    .step {
      position: relative;
      display: grid;
      gap: 0.75rem;
      align-content: start;
      padding: 2rem 1.5rem 1.5rem;
      border-radius: var(--app-radius-lg);
      background: #fff;
      box-shadow: var(--app-shadow-1);
    }
    .num {
      position: absolute;
      top: 1rem;
      right: 1.25rem;
      font-family: var(--app-font-display);
      font-size: 3rem;
      line-height: 1;
      color: var(--app-sand-light);
    }
    h3 {
      margin: 0;
      font-size: 1.5rem;
    }
    p {
      margin: 0;
      color: var(--app-ink-soft);
    }
  `,
})
export class HowItWorks {}
