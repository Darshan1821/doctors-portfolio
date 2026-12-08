import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { LucideArrowLeft, LucideRotateCcw } from '@lucide/angular';
import {
  DOSHAS,
  DOSHA_NAME,
  DOSHA_NOTES,
  QUESTIONS,
  encodePrakriti,
  prakritiLabel,
  scorePrakriti,
} from '../../../data/engagement/prakriti';
import { Seo } from '../../../shared/seo/seo';
import { Crumb, PageHeader } from '../ui/page-header';

/**
 * HERO-9: Prakriti self-assessment. One question at a time, result at once, all
 * in the browser (no data is sent anywhere unless the person saves it).
 */
@Component({
  selector: 'app-prakriti-page',
  imports: [PageHeader, MatButtonModule, RouterLink, LucideArrowLeft, LucideRotateCcw],
  template: `
    <app-page-header
      background="testimonial-bg"
      eyebrow="Know your constitution"
      title="Prakriti quiz"
      [crumbs]="crumbs"
    />
    <section class="mx-auto grid max-w-2xl gap-6 px-4 py-12">
      @if (!done()) {
        <p class="m-0 text-ink-soft">
          {{ total }} short questions about how you have usually been over most of your life (not
          just recently). Pick the answer that fits you best. Takes about two minutes.
        </p>
        <div class="grid gap-2">
          <div class="flex items-center justify-between text-sm text-ink-soft">
            <span>Question {{ index() + 1 }} of {{ total }}</span>
            <span>{{ progress() }}%</span>
          </div>
          <div
            class="bar"
            role="progressbar"
            aria-label="Quiz progress"
            [attr.aria-valuenow]="progress()"
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <span [style.width.%]="progress()"></span>
          </div>
        </div>

        @let q = question();
        <fieldset class="question" #card>
          <legend tabindex="-1" #legend>{{ q.topic }}</legend>
          <div class="grid gap-3">
            @for (o of q.options; track $index) {
              <label class="option" [class.chosen]="answers()[index()] === $index">
                <input
                  type="radio"
                  [name]="q.id"
                  [value]="$index"
                  [checked]="answers()[index()] === $index"
                  (change)="choose($index)"
                />
                <span>{{ o }}</span>
              </label>
            }
          </div>
        </fieldset>
        <div class="flex items-center justify-between gap-2">
          <button matButton type="button" (click)="back()" [disabled]="index() === 0">
            <svg lucideArrowLeft matButtonIcon [size]="16" aria-hidden="true"></svg>Back
          </button>
          @if (answers()[index()] !== undefined && index() < total - 1) {
            <button matButton="outlined" type="button" (click)="next()">Next</button>
          }
        </div>
      } @else {
        @let r = result();
        <div class="result" role="status" aria-live="polite" #resultEl tabindex="-1">
          <p class="m-0 text-sm font-semibold tracking-wide text-gold-text uppercase">
            Your likely Prakriti
          </p>
          <h2 class="m-0 text-4xl">{{ label() }}</h2>
          <ul class="bars" aria-label="Your scores">
            @for (d of doshas; track d) {
              <li>
                <span class="name">{{ names[d] }}</span>
                <span class="track"
                  ><span [class]="'fill ' + d" [style.width.%]="r[d]"></span
                ></span>
                <span class="pct">{{ r[d] }}%</span>
              </li>
            }
          </ul>
          @for (d of r.dominant; track d) {
            <div class="note">
              <h3 class="m-0 text-xl">{{ names[d] }}</h3>
              <p class="m-0">{{ notes[d].qualities }}</p>
              <ul class="m-0 list-disc pl-5">
                @for (tip of notes[d].balance; track tip) {
                  <li>{{ tip }}</li>
                }
              </ul>
            </div>
          }
          <p class="m-0 text-sm text-ink-soft">
            This is a general guide, not a diagnosis. Your doctor assesses your Prakriti and any
            imbalance (Vikriti) in person before advising treatment.
          </p>
          <div class="flex flex-wrap gap-2">
            <a matButton="filled" routerLink="/patient/book">Book a consultation</a>
            <a
              matButton="outlined"
              routerLink="/patient/profile"
              [queryParams]="{ prakriti: code() }"
              >Save to my profile</a
            >
            <button matButton type="button" (click)="restart()">
              <svg lucideRotateCcw matButtonIcon [size]="16" aria-hidden="true"></svg>Retake
            </button>
          </div>
        </div>
      }
    </section>
  `,
  styles: `
    .bar {
      height: 6px;
      border-radius: 999px;
      background: var(--app-sand-light);
      overflow: hidden;
    }
    .bar span {
      display: block;
      height: 100%;
      background: var(--app-olive);
      transition: width 200ms ease;
    }
    .question {
      display: grid;
      gap: 1rem;
      margin: 0;
      padding: 1.5rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
    }
    legend {
      float: left;
      width: 100%;
      margin-bottom: 0.25rem;
      font-family: var(--app-font-display);
      font-size: 1.75rem;
      color: var(--app-olive-dark);
      outline: none;
    }
    .option {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-height: 3.25rem;
      padding: 0.75rem 1rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-md);
      cursor: pointer;
      transition:
        border-color 120ms ease,
        background-color 120ms ease;
    }
    .option:hover {
      border-color: var(--app-olive);
    }
    .option.chosen {
      border-color: var(--app-olive);
      background: color-mix(in srgb, var(--app-olive) 8%, #fff);
      font-weight: 600;
    }
    .option input {
      flex: none;
      width: 1.125rem;
      height: 1.125rem;
      accent-color: var(--app-olive);
    }
    .option:has(input:focus-visible) {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 2px;
    }
    .result {
      display: grid;
      gap: 1.25rem;
      padding: 1.75rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
      outline: none;
    }
    .bars {
      display: grid;
      gap: 0.625rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .bars li {
      display: grid;
      grid-template-columns: 4rem 1fr 3rem;
      align-items: center;
      gap: 0.75rem;
    }
    .name {
      font-weight: 600;
    }
    .track {
      height: 0.625rem;
      border-radius: 999px;
      background: var(--app-sand-light);
      overflow: hidden;
    }
    .fill {
      display: block;
      height: 100%;
      border-radius: 999px;
    }
    .fill.vata {
      background: #8a9bb0;
    }
    .fill.pitta {
      background: #c9783f;
    }
    .fill.kapha {
      background: var(--app-olive);
    }
    .pct {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .note {
      display: grid;
      gap: 0.5rem;
      padding: 1rem 1.25rem;
      border-radius: var(--app-radius-md);
      background: var(--app-sand-light);
    }
    @media (prefers-reduced-motion: reduce) {
      .bar span,
      .option {
        transition: none;
      }
    }
  `,
})
export class PrakritiPage {
  protected readonly crumbs: Crumb[] = [{ label: 'Home', link: '/' }, { label: 'Prakriti quiz' }];
  protected readonly total = QUESTIONS.length;
  protected readonly doshas = DOSHAS;
  protected readonly names = DOSHA_NAME;
  protected readonly notes = DOSHA_NOTES;

  protected readonly index = signal(0);
  protected readonly answers = signal<number[]>([]);
  protected readonly done = signal(false);
  private readonly legend = viewChild<ElementRef<HTMLElement>>('legend');
  private readonly resultEl = viewChild<ElementRef<HTMLElement>>('resultEl');

  protected readonly question = computed(() => QUESTIONS[this.index()]);
  protected readonly progress = computed(() =>
    Math.round((this.answers().filter((a) => a !== undefined).length / this.total) * 100),
  );
  protected readonly result = computed(() => scorePrakriti(this.answers()));
  protected readonly label = computed(() => prakritiLabel(this.result()));
  protected readonly code = computed(() => encodePrakriti(this.result()));

  constructor() {
    inject(Seo).set({
      title: 'Prakriti quiz: know your Ayurvedic constitution',
      description:
        'A two-minute self-assessment of your Vata, Pitta and Kapha balance, with simple daily tips. Not a diagnosis.',
      path: '/prakriti',
    });
  }

  protected choose(i: number): void {
    const a = [...this.answers()];
    a[this.index()] = i;
    this.answers.set(a);
    // Move on after a moment so the choice is seen.
    setTimeout(() => {
      if (this.index() < this.total - 1) this.next();
      else if (a.filter((x) => x !== undefined).length === this.total) this.finish();
    }, 180);
  }

  protected next(): void {
    if (this.index() < this.total - 1) {
      this.index.update((i) => i + 1);
      this.focus(this.legend);
    }
  }

  protected back(): void {
    if (this.index() > 0) {
      this.index.update((i) => i - 1);
      this.focus(this.legend);
    }
  }

  protected restart(): void {
    this.answers.set([]);
    this.index.set(0);
    this.done.set(false);
    this.focus(this.legend);
  }

  private finish(): void {
    this.done.set(true);
    this.focus(this.resultEl);
  }

  /** Keyboard and screen-reader users land on the new content. */
  private focus(el: () => ElementRef<HTMLElement> | undefined): void {
    setTimeout(() => el()?.nativeElement.focus({ preventScroll: false }));
  }
}
