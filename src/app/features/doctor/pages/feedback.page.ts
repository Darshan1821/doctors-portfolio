import { Component, computed, inject, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { RouterLink } from '@angular/router';
import { WorkerApi } from '../../../core/api/worker-api';
import { dayLabel } from '../../../data/booking/booking-ui';
import {
  FEEDBACK_REPLY_MAX,
  RATING_WORDS,
  VisitFeedback,
  publicName,
} from '../../../data/engagement/feedback';
import { FirestoreData } from '../../../data/firestore-data';
import { valueOf } from '../../../shared/resource-value';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Pill } from '../../../shared/ui/pill';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Skeleton } from '../../../shared/ui/skeleton';
import { StarRating } from '../../../shared/ui/star-rating';
import { Toast } from '../../../shared/ui/toast';
import { DoctorWorkspace } from '../data/workspace';

type Filter = 'reply' | 'publish' | 'all';

/** DOC-31: feedback on the doctor's visits; reply, and show on the website with consent. */
@Component({
  selector: 'app-doctor-feedback',
  imports: [
    PortalPage,
    FormsModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatInputModule,
    MatSlideToggleModule,
    RouterLink,
    EmptyState,
    Pill,
    Skeleton,
    StarRating,
  ],
  template: `
    <app-portal-page
      title="Feedback"
      description="What patients said after their visits. Reply to thank them, and show the ones they allowed on your public page."
    >
      @if (summary(); as s) {
        <p class="summary">
          <app-star-rating [value]="s.average" [size]="20" />
          <span class="text-2xl font-semibold">{{ s.average.toFixed(1) }}</span>
          <span class="text-ink-soft"
            >from {{ s.count }} {{ s.count === 1 ? 'review' : 'reviews' }}</span
          >
        </p>
      }

      <mat-button-toggle-group
        [value]="filter()"
        (change)="filter.set($event.value)"
        aria-label="Show feedback"
        class="justify-self-start"
      >
        <mat-button-toggle value="reply">To reply ({{ counts().reply }})</mat-button-toggle>
        <mat-button-toggle value="publish">Can show ({{ counts().publish }})</mat-button-toggle>
        <mat-button-toggle value="all">All</mat-button-toggle>
      </mat-button-toggle-group>

      @if (list.isLoading() && !list.hasValue()) {
        <app-skeleton label="Loading feedback" [rows]="4" />
      } @else if (list.error()) {
        <app-empty-state framed tone="error" title="Feedback could not be loaded">
          <button matButton="outlined" type="button" (click)="list.reload()">Retry</button>
        </app-empty-state>
      } @else if (!visible().length) {
        <app-empty-state
          framed
          [title]="filter() === 'all' ? 'No feedback yet' : 'Nothing here'"
          message="After you mark a visit complete, the patient can rate it. You get a notification when they do."
        />
      } @else {
        <ul class="cards" aria-label="Feedback">
          @for (f of visible(); track f.id) {
            <li class="card">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="grid gap-1">
                  <div class="flex items-center gap-2">
                    <app-star-rating [value]="f.rating" [size]="18" />
                    <span class="text-sm text-ink-soft">{{ words[f.rating] }}</span>
                  </div>
                  <p class="m-0 font-semibold">
                    <a [routerLink]="['/doctor/patients', f.patientId]">{{ f.patientName }}</a>
                  </p>
                  <p class="m-0 text-sm text-ink-soft">
                    Visit {{ day(f.date) }} · {{ f.locationName }}
                  </p>
                </div>
                @if (f.testimonialStatus === 'published') {
                  <app-pill tone="success">On your page</app-pill>
                } @else if (f.publishConsent && f.text) {
                  <app-pill tone="info">May be shown</app-pill>
                }
              </div>

              @if (f.text) {
                <p class="message">{{ f.text }}</p>
              } @else {
                <p class="m-0 text-sm text-ink-soft">No written comment.</p>
              }

              @if (editing() === f.id) {
                <form class="grid gap-2" (submit)="saveReply($event, f)" novalidate>
                  <mat-form-field subscriptSizing="dynamic">
                    <mat-label>Your reply (the patient sees it)</mat-label>
                    <textarea
                      matInput
                      name="reply"
                      rows="3"
                      [(ngModel)]="draft"
                      [maxlength]="replyMax"
                    ></textarea>
                  </mat-form-field>
                  <div class="flex gap-2">
                    <button matButton="filled" type="submit" [disabled]="busy() === f.id">
                      Save reply
                    </button>
                    <button matButton type="button" (click)="editing.set(null)">Cancel</button>
                  </div>
                </form>
              } @else if (f.doctorReply) {
                <div class="reply">
                  <p class="m-0 text-sm font-semibold">Your reply</p>
                  <p class="m-0 whitespace-pre-line">{{ f.doctorReply }}</p>
                </div>
              }

              <div class="flex flex-wrap items-center gap-3">
                @if (editing() !== f.id) {
                  <button matButton="outlined" type="button" (click)="edit(f)">
                    {{ f.doctorReply ? 'Edit reply' : 'Reply' }}
                  </button>
                }
                @if (f.publishConsent && f.text.length >= 10) {
                  <mat-slide-toggle
                    class="ml-auto"
                    [checked]="f.testimonialStatus === 'published'"
                    [disabled]="busy() === f.id"
                    (change)="publish(f, $event.checked)"
                  >
                    Show on my page as {{ name(f.patientName) }}
                  </mat-slide-toggle>
                } @else if (f.text) {
                  <span class="ml-auto text-sm text-ink-soft">The patient keeps this private</span>
                }
              </div>
            </li>
          }
        </ul>
      }
    </app-portal-page>
  `,
  styles: `
    .summary {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      margin: 0;
    }
    .cards {
      display: grid;
      gap: 1rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .card {
      display: grid;
      gap: 0.75rem;
      padding: 1.25rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
    }
    .message {
      margin: 0;
      white-space: pre-line;
      overflow-wrap: anywhere;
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
export class DoctorFeedbackPage {
  private readonly ws = inject(DoctorWorkspace);
  private readonly data = inject(FirestoreData);
  private readonly api = inject(WorkerApi);
  private readonly toast = inject(Toast);
  protected readonly words = RATING_WORDS;
  protected readonly day = dayLabel;
  protected readonly name = publicName;
  protected readonly replyMax = FEEDBACK_REPLY_MAX;

  protected readonly filter = signal<Filter>('reply');
  protected readonly busy = signal<string | null>(null);
  protected readonly editing = signal<string | null>(null);
  protected draft = '';

  protected readonly list = resource({
    params: () => this.ws.uid() || undefined,
    loader: async ({ params: uid }) =>
      (
        await this.data.list<VisitFeedback>('feedback', {
          where: [['doctorUid', '==', uid]],
          limit: 300,
        })
      ).sort((a, b) => b.date.localeCompare(a.date)),
  });

  private readonly rows = computed(() => valueOf(this.list) ?? []);
  private readonly canShow = (f: VisitFeedback) =>
    f.publishConsent && f.text.length >= 10 && f.testimonialStatus !== 'published';
  protected readonly counts = computed(() => ({
    reply: this.rows().filter((f) => !f.doctorReply).length,
    publish: this.rows().filter(this.canShow).length,
  }));
  protected readonly visible = computed(() => {
    const f = this.filter();
    if (f === 'reply') return this.rows().filter((x) => !x.doctorReply);
    if (f === 'publish') return this.rows().filter(this.canShow);
    return this.rows();
  });
  protected readonly summary = computed(() => {
    const r = this.rows();
    if (!r.length) return null;
    const average = Math.round((r.reduce((s, f) => s + f.rating, 0) / r.length) * 10) / 10;
    return { average, count: r.length };
  });

  protected edit(f: VisitFeedback): void {
    this.draft = f.doctorReply ?? '';
    this.editing.set(f.id);
  }

  protected async saveReply(event: Event, f: VisitFeedback): Promise<void> {
    event.preventDefault();
    this.busy.set(f.id);
    try {
      await this.api.post(`/feedback/${f.id}/reply`, { reply: this.draft.trim() }, { auth: true });
      this.toast.ok(f.doctorReply ? 'Reply updated.' : 'Reply sent. The patient has been told.');
      this.editing.set(null);
      this.list.reload();
    } catch (err) {
      this.toast.error(err, 'The reply could not be saved.');
    } finally {
      this.busy.set(null);
    }
  }

  protected async publish(f: VisitFeedback, show: boolean): Promise<void> {
    this.busy.set(f.id);
    try {
      await this.api.post(`/feedback/${f.id}/publish`, { publish: show }, { auth: true });
      this.toast.ok(show ? 'Shown on the website.' : 'Removed from the website.');
    } catch (err) {
      this.toast.error(err);
    } finally {
      this.busy.set(null);
      this.list.reload();
    }
  }
}
