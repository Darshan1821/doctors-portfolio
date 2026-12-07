import { valueOf } from '../../../shared/resource-value';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { LucideMail, LucideMessageCircle, LucidePhone } from '@lucide/angular';
import { FirestoreData } from '../../../data/firestore-data';
import { telUrl, whatsappUrl } from '../../../data/site-content';
import { EmptyState } from '../../../shared/ui/empty-state';
import { formatDateTime } from '../../../shared/ui/format';
import { Pill, PillTone } from '../../../shared/ui/pill';
import { PortalPage } from '../../../shared/ui/portal-page';
import { Skeleton } from '../../../shared/ui/skeleton';
import { Toast } from '../../../shared/ui/toast';
import { Question, QuestionStatus } from '../data/doctor-models';
import { DoctorWorkspace } from '../data/workspace';

const LABEL: Record<QuestionStatus, string> = {
  pending: 'New',
  'in progress': 'Replied',
  resolved: 'Closed',
};
const TONE: Record<QuestionStatus, PillTone> = {
  pending: 'warn',
  'in progress': 'info',
  resolved: 'muted',
};

/** DOC-30: "Ask the doctor" questions sent to this doctor from their public page. */
@Component({
  selector: 'app-doctor-questions',
  imports: [
    PortalPage,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatSelectModule,
    Pill,
    Skeleton,
    EmptyState,
    LucideMail,
    LucidePhone,
    LucideMessageCircle,
  ],
  template: `
    <app-portal-page
      title="Questions"
      description="Questions patients sent from your page. Reply by email, phone or WhatsApp, then mark them."
    >
      <mat-button-toggle-group
        [value]="filter()"
        (change)="filter.set($event.value)"
        aria-label="Show questions"
        class="justify-self-start"
      >
        <mat-button-toggle value="open">Open ({{ openCount() }})</mat-button-toggle>
        <mat-button-toggle value="all">All</mat-button-toggle>
      </mat-button-toggle-group>

      @if (questions.isLoading() && !questions.hasValue()) {
        <app-skeleton label="Loading questions" [rows]="4" />
      } @else if (questions.error()) {
        <app-empty-state framed tone="error" title="Questions could not be loaded">
          <button matButton="outlined" type="button" (click)="questions.reload()">Retry</button>
        </app-empty-state>
      } @else if (!visible().length) {
        <app-empty-state
          framed
          [title]="filter() === 'open' ? 'No open questions' : 'No questions yet'"
          message="When a patient uses “Ask the doctor” on your page, it shows up here and you get an email."
        />
      } @else {
        <ul class="cards" aria-label="Questions">
          @for (q of visible(); track q.id) {
            <li class="card">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="grid gap-0.5">
                  <h2 class="m-0 text-xl">{{ q.patientName }}</h2>
                  <p class="m-0 text-sm text-ink-soft">{{ when(q.createdAt) }}</p>
                </div>
                <app-pill [tone]="tone(q.status)">{{ label(q.status) }}</app-pill>
              </div>
              <p class="message">{{ q.message }}</p>
              <div class="flex flex-wrap items-center gap-2">
                <a matButton="outlined" [href]="mail(q)">
                  <svg lucideMail matButtonIcon [size]="16" aria-hidden="true"></svg>Email
                </a>
                <a matButton="outlined" [href]="tel(q.patientMobileNo)">
                  <svg lucidePhone matButtonIcon [size]="16" aria-hidden="true"></svg>Call
                </a>
                <a matButton="outlined" [href]="wa(q)" target="_blank" rel="noopener">
                  <svg lucideMessageCircle matButtonIcon [size]="16" aria-hidden="true"></svg
                  >WhatsApp
                </a>
                <mat-form-field class="status" subscriptSizing="dynamic">
                  <mat-label>Status</mat-label>
                  <mat-select
                    [value]="q.status"
                    (selectionChange)="setStatus(q, $event.value)"
                    [disabled]="busy() === q.id"
                  >
                    <mat-option value="pending">New</mat-option>
                    <mat-option value="in progress">Replied</mat-option>
                    <mat-option value="resolved">Closed</mat-option>
                  </mat-select>
                </mat-form-field>
              </div>
            </li>
          }
        </ul>
      }
    </app-portal-page>
  `,
  styles: `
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
    .status {
      width: 10rem;
      margin-left: auto;
    }
  `,
})
export class DoctorQuestionsPage {
  private readonly ws = inject(DoctorWorkspace);
  private readonly data = inject(FirestoreData);
  private readonly toast = inject(Toast);

  protected readonly filter = signal<'open' | 'all'>('open');
  protected readonly busy = signal<string | null>(null);
  protected readonly when = formatDateTime;
  protected readonly tel = telUrl;
  protected readonly label = (s: QuestionStatus) => LABEL[s] ?? s;
  protected readonly tone = (s: QuestionStatus) => TONE[s] ?? 'muted';

  protected readonly questions = resource({
    params: () => this.ws.uid() || undefined,
    loader: async ({ params: uid }) =>
      (await this.data.cachedList<Question>('queries', { where: [['doctorUid', '==', uid]] })).sort(
        (a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0),
      ),
  });
  protected readonly openCount = computed(
    () => (valueOf(this.questions) ?? []).filter((q) => q.status !== 'resolved').length,
  );
  protected readonly visible = computed(() => {
    const all = valueOf(this.questions) ?? [];
    return this.filter() === 'all' ? all : all.filter((q) => q.status !== 'resolved');
  });

  protected mail(q: Question): string {
    const quoted = q.message
      .split('\n')
      .map((l) => `> ${l}`)
      .join('\n');
    return `mailto:${q.patientEmail}?subject=${encodeURIComponent('Re: your question')}&body=${encodeURIComponent(`Dear ${q.patientName},\n\n\n\n${quoted}`)}`;
  }

  protected wa(q: Question): string {
    const n = String(q.patientMobileNo ?? '')
      .replace(/\D/g, '')
      .replace(/^(\d{10})$/, '91$1');
    return whatsappUrl(n, `Hello ${q.patientName}, this is about the question you sent: `);
  }

  protected async setStatus(q: Question, status: QuestionStatus): Promise<void> {
    this.busy.set(q.id);
    try {
      await this.data.update(`queries/${q.id}`, { status });
      this.questions.reload();
      this.toast.ok(`Marked as ${LABEL[status].toLowerCase()}.`);
    } catch (err) {
      this.toast.error(err);
    } finally {
      this.busy.set(null);
    }
  }
}
