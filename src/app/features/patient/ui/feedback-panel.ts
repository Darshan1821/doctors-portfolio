import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { addDaysIso } from '../../../data/booking/slots';
import { Appointment } from '../../../data/booking/types';
import {
  FEEDBACK_TEXT_MAX,
  FEEDBACK_WINDOW_DAYS,
  RATING_WORDS,
} from '../../../data/engagement/feedback';
import { valueOf } from '../../../shared/resource-value';
import { todayIst } from '../../../shared/time/ist';
import { StarInput } from '../../../shared/ui/star-input';
import { StarRating } from '../../../shared/ui/star-rating';
import { Toast } from '../../../shared/ui/toast';
import { PatientStore } from '../data/patient-store';

/** PAT-36: rate a completed visit, see the doctor's reply, choose whether it may be shown publicly. */
@Component({
  selector: 'app-feedback-panel',
  imports: [
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    StarInput,
    StarRating,
  ],
  template: `
    @if (fb.hasValue() || open()) {
      <section class="panel" aria-labelledby="fb-h">
        <h2 id="fb-h" class="m-0 text-xl">Your feedback</h2>
        @if (fb.value(); as f) {
          <div class="flex items-center gap-2">
            <app-star-rating [value]="f.rating" [size]="18" />
            <span class="text-sm text-ink-soft">{{ words[f.rating] }}</span>
          </div>
          @if (f.text) {
            <p class="m-0 whitespace-pre-line">{{ f.text }}</p>
          }
          @if (f.doctorReply) {
            <div class="reply">
              <p class="m-0 text-sm font-semibold">Reply from {{ f.doctorName }}</p>
              <p class="m-0 whitespace-pre-line">{{ f.doctorReply }}</p>
            </div>
          }
          @if (f.text) {
            <mat-checkbox
              [checked]="f.publishConsent"
              [disabled]="busy()"
              (change)="consent($event.checked)"
            >
              Show my comment on the clinic website (first name and initial only)
            </mat-checkbox>
            @if (f.testimonialStatus === 'published' && f.publishConsent) {
              <p class="m-0 text-sm text-ink-soft">
                It is on the website now. Untick to remove it.
              </p>
            }
          }
          @if (review.value(); as url) {
            <div class="google">
              <p class="m-0 text-sm">
                Would you also share your experience on Google? It helps others find the clinic.
              </p>
              <a
                matButton="outlined"
                class="justify-self-start"
                [href]="url"
                target="_blank"
                rel="noopener"
                >Review on Google</a
              >
            </div>
          }
        } @else {
          <p class="m-0 text-ink-soft">
            How was your visit with {{ appointment().doctorName }}? Your doctor sees your feedback.
          </p>
          <form class="grid gap-3" (submit)="send($event)" novalidate>
            <app-star-input [(value)]="rating" label="Your rating" />
            <mat-form-field subscriptSizing="dynamic">
              <mat-label>Comments (optional)</mat-label>
              <textarea
                matInput
                name="text"
                rows="4"
                [(ngModel)]="text"
                [maxlength]="max"
                placeholder="What helped? Anything we could do better?"
              ></textarea>
              <mat-hint align="end">{{ text.length }} / {{ max }}</mat-hint>
            </mat-form-field>
            <mat-checkbox name="consent" [(ngModel)]="publish">
              You may show my comment on the clinic website (first name and initial only)
            </mat-checkbox>
            @if (error()) {
              <p class="m-0 text-sm text-error" role="alert">{{ error() }}</p>
            }
            <button matButton="filled" type="submit" class="justify-self-start" [disabled]="busy()">
              {{ busy() ? 'Sending…' : 'Send feedback' }}
            </button>
          </form>
        }
      </section>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
    .panel {
      display: grid;
      gap: 1rem;
      padding: 1.5rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
      min-width: 0;
    }
    .google {
      display: grid;
      gap: 0.5rem;
      padding-top: 1rem;
      border-top: 1px solid var(--mat-sys-outline-variant);
    }
    .reply {
      display: grid;
      gap: 0.25rem;
      padding: 0.75rem 1rem;
      border-left: 3px solid var(--app-olive);
      border-radius: 0 var(--app-radius-md) var(--app-radius-md) 0;
      background: color-mix(in srgb, var(--app-olive) 7%, transparent);
    }
  `,
})
export class FeedbackPanel {
  readonly appointment = input.required<Appointment>();
  private readonly store = inject(PatientStore);
  private readonly toast = inject(Toast);
  protected readonly words = RATING_WORDS;
  protected readonly max = FEEDBACK_TEXT_MAX;

  /** Feedback is open for completed visits within the window. */
  protected readonly open = computed(() => {
    const a = this.appointment();
    return a.status === 'COMPLETED' && a.date >= addDaysIso(todayIst(), -FEEDBACK_WINDOW_DAYS);
  });

  protected readonly fb = resource({
    params: () => (this.appointment().status === 'COMPLETED' ? this.appointment().id : undefined),
    loader: ({ params }) => this.store.feedbackFor(params),
  });

  /**
   * Offered to everyone who gave feedback, whatever the rating: asking only happy
   * patients ("review gating") is against Google's review policy.
   */
  protected readonly review = resource({
    params: () => (this.fb.value() ? this.appointment().location : undefined),
    loader: ({ params }) => this.store.reviewLink(params),
  });

  protected rating = 0;
  protected text = '';
  protected publish = false;
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected async send(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set('');
    if (!this.rating) return this.error.set('Choose a star rating.');
    if (this.publish && this.text.trim().length < 10)
      return this.error.set('Write a few words if you would like it shown on the website.');
    this.busy.set(true);
    try {
      await this.store.giveFeedback({
        appointmentId: this.appointment().id,
        rating: this.rating,
        text: this.text.trim(),
        publishConsent: this.publish,
      });
      this.toast.ok('Thank you for your feedback.');
      this.fb.reload();
    } catch (err) {
      this.toast.error(err, 'Feedback could not be sent. Please try again.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async consent(on: boolean): Promise<void> {
    const f = valueOf(this.fb);
    if (!f) return;
    this.busy.set(true);
    try {
      await this.store.setFeedbackConsent(f.id, on);
      this.toast.ok(on ? 'Thank you. Your doctor may now share it.' : 'Removed from the website.');
    } catch (err) {
      this.toast.error(err);
    } finally {
      this.busy.set(false);
      this.fb.reload();
    }
  }
}
