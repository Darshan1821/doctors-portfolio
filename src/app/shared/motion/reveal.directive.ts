import {
  DestroyRef,
  Directive,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  inject,
  input,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/**
 * Fades + lifts an element in when it scrolls into view.
 * Usage: `<section appReveal [revealDelay]="100">`.
 * Content stays visible without JS (prerendered HTML) and with reduced motion.
 */
@Directive({
  selector: '[appReveal]',
  host: { class: 'app-reveal', '[style.--app-reveal-delay.ms]': 'revealDelay()' },
})
export class RevealDirective {
  readonly revealDelay = input(0);

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    const isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

    if (!isBrowser) {
      // Prerendered HTML must never ship hidden content.
      el.classList.add('is-revealed');
      return;
    }

    afterNextRender(() => {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced || !('IntersectionObserver' in window)) {
        el.classList.add('is-revealed');
        return;
      }
      el.classList.remove('is-revealed');
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            el.classList.add('is-revealed');
            observer.disconnect();
          }
        },
        { rootMargin: '0px 0px -10% 0px', threshold: 0.1 },
      );
      observer.observe(el);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }
}
