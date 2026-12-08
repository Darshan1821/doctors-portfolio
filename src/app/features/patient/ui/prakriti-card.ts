import { Component, computed, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import { LucideLeaf } from '@lucide/angular';
import {
  DOSHAS,
  DOSHA_NAME,
  PrakritiResult,
  decodePrakriti,
  prakritiLabel,
} from '../../../data/engagement/prakriti';
import { valueOf } from '../../../shared/resource-value';
import { Toast } from '../../../shared/ui/toast';
import { PatientStore } from '../data/patient-store';

/**
 * PAT-5: the Prakriti quiz result on the profile. A fresh result arrives as
 * `?prakriti=v35p45k20` from the public quiz and is saved only on confirm.
 */
@Component({
  selector: 'app-prakriti-card',
  imports: [MatButtonModule, RouterLink, LucideLeaf],
  template: `
    <section class="panel" [class.pending]="!!pending()" aria-labelledby="prakriti-h">
      <h2 id="prakriti-h" class="m-0 flex items-center gap-2 text-xl">
        <svg lucideLeaf [size]="20" aria-hidden="true" class="text-olive"></svg>Prakriti
      </h2>
      @if (pending(); as r) {
        <p class="m-0">
          Your quiz result: <strong>{{ label(r) }}</strong> ({{ scores(r) }}).
          @if (saved(); as s) {
            It replaces {{ s }}.
          }
        </p>
        <p class="m-0 text-sm text-ink-soft">
          Save it so the doctors treating you can see it before your visit.
        </p>
        <div class="flex flex-wrap gap-2">
          <button matButton="filled" type="button" (click)="save(r)" [disabled]="busy()">
            {{ busy() ? 'Saving…' : 'Save to my profile' }}
          </button>
          <button matButton type="button" (click)="dismiss()">Not now</button>
        </div>
      } @else if (saved(); as s) {
        <p class="m-0">
          <strong>{{ s }}</strong>
          @if (quiz(); as q) {
            <span class="text-ink-soft"> ({{ scores(q) }}, from the quiz)</span>
          }
        </p>
        <a matButton class="justify-self-start" routerLink="/prakriti">Retake the quiz</a>
      } @else {
        <p class="m-0 text-sm text-ink-soft">
          Not known yet. A two-minute quiz gives a first idea of your constitution; your doctor
          confirms it in person.
        </p>
        <a matButton="outlined" class="justify-self-start" routerLink="/prakriti">Take the quiz</a>
      }
    </section>
  `,
  styles: `
    .panel {
      display: grid;
      gap: 0.75rem;
      padding: 1.5rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
    }
    .panel.pending {
      border-color: color-mix(in srgb, var(--app-gold) 60%, transparent);
      background: color-mix(in srgb, var(--app-gold) 10%, #fff);
    }
  `,
})
export class PrakritiCard {
  /** The raw `?prakriti=` value, if any. */
  readonly code = input<string | null>(null);

  private readonly store = inject(PatientStore);
  private readonly toast = inject(Toast);
  private readonly router = inject(Router);
  protected readonly busy = signal(false);
  private readonly dismissed = signal(false);

  protected readonly pending = computed(() =>
    this.dismissed() ? null : decodePrakriti(this.code()),
  );
  protected readonly saved = computed(() => valueOf(this.store.profile)?.prakriti || null);
  protected readonly quiz = computed(() => valueOf(this.store.profile)?.prakritiQuiz ?? null);

  protected label(r: PrakritiResult): string {
    return prakritiLabel(r);
  }

  protected scores(r: Pick<PrakritiResult, 'vata' | 'pitta' | 'kapha'>): string {
    return DOSHAS.map((d) => `${DOSHA_NAME[d]} ${r[d]}%`).join(', ');
  }

  protected async save(r: PrakritiResult): Promise<void> {
    this.busy.set(true);
    try {
      await this.store.savePrakriti(r);
      this.toast.ok('Prakriti saved.');
      this.dismiss();
    } catch (err) {
      this.toast.error(err, 'Your result could not be saved. Please try again.');
    } finally {
      this.busy.set(false);
    }
  }

  protected dismiss(): void {
    this.dismissed.set(true);
    void this.router.navigate([], {
      queryParams: { prakriti: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
