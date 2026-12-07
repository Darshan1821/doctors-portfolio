import { Component, computed, effect, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatSelectModule } from '@angular/material/select';
import { MatTabsModule } from '@angular/material/tabs';
import { LucideMail, LucideMessageCircle, LucidePhone } from '@lucide/angular';
import { LegacyDoctorDoc } from '../../../data/models';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Skeleton } from '../../../shared/ui/skeleton';
import { telUrl, whatsappUrl } from '../../../data/site-content';
import { AdminData } from '../../../data/admin-data';
import { Pager } from '../../../data/pager';
import { valueOf } from '../../../shared/resource-value';
import { AdminQuery, AppFeedback, AppFeedbackStatus, QueryStatus } from '../data/admin-models';
import { PortalPage } from '../../../shared/ui/portal-page';
import { doctorName, formatDateTime } from '../../../shared/ui/format';
import { Pill, PillTone } from '../../../shared/ui/pill';
import { Toast } from '../../../shared/ui/toast';

type QueryFilter = 'open' | 'resolved' | 'all';

const Q_TONE: Record<QueryStatus, PillTone> = {
  pending: 'warn',
  'in progress': 'info',
  resolved: 'success',
};
const Q_LABEL: Record<QueryStatus, string> = {
  pending: 'New',
  'in progress': 'In progress',
  resolved: 'Resolved',
};
const F_TONE: Record<AppFeedbackStatus, PillTone> = {
  new: 'warn',
  reviewed: 'info',
  done: 'success',
};

const OPEN: QueryStatus[] = ['pending', 'in progress'];

const newestFirst = <T extends { createdAt?: Date }>(list: T[]) =>
  list.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));

/**
 * ADM-6 / ADM-7: website enquiries and app feedback, newest first.
 * Reads stay small as both collections grow: open enquiries are one status query,
 * history and feedback load a page at a time, and status changes update the row
 * in place instead of reading the list again.
 */
@Component({
  selector: 'app-admin-inbox',
  imports: [
    PortalPage,
    MatTabsModule,
    MatButtonModule,
    MatButtonToggleModule,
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
      title="Inbox"
      description="Enquiries from the website and feedback about the app."
    >
      <mat-tab-group
        mat-stretch-tabs="false"
        animationDuration="150ms"
        (selectedIndexChange)="$event === 1 && feedback.start()"
      >
        <mat-tab [label]="'Enquiries' + (openCount() ? ' (' + openCount() + ')' : '')">
          <div class="grid gap-4 pt-5">
            <mat-button-toggle-group
              [value]="filter()"
              (change)="filter.set($event.value)"
              aria-label="Filter enquiries"
              hideSingleSelectionIndicator
            >
              <mat-button-toggle value="open">Open</mat-button-toggle>
              <mat-button-toggle value="resolved">Resolved</mat-button-toggle>
              <mat-button-toggle value="all">All</mat-button-toggle>
            </mat-button-toggle-group>

            @if (listLoading()) {
              <app-skeleton label="Loading enquiries" [rows]="4" />
            } @else if (listError()) {
              <app-empty-state framed tone="error" title="Enquiries could not be loaded">
                <button matButton="outlined" type="button" (click)="retry()">Retry</button>
              </app-empty-state>
            } @else if (!visible().length) {
              <app-empty-state
                framed
                [title]="filter() === 'open' ? 'All caught up' : 'Nothing here'"
                message="New enquiries also arrive in the clinic Gmail."
              />
            } @else {
              <ul class="cards" aria-label="Enquiries">
                @for (q of visible(); track q.id) {
                  <li class="card">
                    <div class="flex flex-wrap items-start justify-between gap-2">
                      <div class="grid gap-0.5">
                        <h2 class="m-0 text-xl">{{ q.patientName }}</h2>
                        <p class="m-0 text-sm text-ink-soft">
                          {{ when(q.createdAt) }}
                          @if (doctorOf(q); as dn) {
                            · for {{ dn }}
                          }
                        </p>
                      </div>
                      <app-pill [tone]="qTone(q.status)">{{ qLabel(q.status) }}</app-pill>
                    </div>
                    <p class="message">{{ q.message }}</p>
                    <div class="flex flex-wrap items-center gap-2">
                      <a
                        matButton="outlined"
                        [href]="'mailto:' + q.patientEmail + '?subject=Re: your enquiry'"
                      >
                        <svg lucideMail matButtonIcon [size]="16" aria-hidden="true"></svg>Email
                      </a>
                      <a matButton="outlined" [href]="tel(q.patientMobileNo)">
                        <svg lucidePhone matButtonIcon [size]="16" aria-hidden="true"></svg>Call
                      </a>
                      <a
                        matButton="outlined"
                        [href]="wa(q.patientMobileNo)"
                        target="_blank"
                        rel="noopener"
                      >
                        <svg lucideMessageCircle matButtonIcon [size]="16" aria-hidden="true"></svg
                        >WhatsApp
                      </a>
                      <mat-form-field class="status" subscriptSizing="dynamic">
                        <mat-label>Status</mat-label>
                        <mat-select
                          [value]="q.status"
                          (selectionChange)="setQueryStatus(q, $event.value)"
                          [disabled]="busy() === q.id"
                        >
                          <mat-option value="pending">New</mat-option>
                          <mat-option value="in progress">In progress</mat-option>
                          <mat-option value="resolved">Resolved</mat-option>
                        </mat-select>
                      </mat-form-field>
                    </div>
                    <p class="m-0 text-sm text-ink-soft">
                      {{ q.patientEmail }} · {{ q.patientMobileNo }}
                    </p>
                  </li>
                }
              </ul>
            }
            @if (filter() !== 'open' && history.items().length && !history.done()) {
              <button
                matButton="outlined"
                type="button"
                class="justify-self-center"
                (click)="history.more()"
                [disabled]="history.loading()"
              >
                {{ history.loading() ? 'Loading…' : 'Show older' }}
              </button>
            }
          </div>
        </mat-tab>

        <mat-tab [label]="'App feedback' + (newFeedback() ? ' (' + newFeedback() + ')' : '')">
          <div class="grid gap-4 pt-5">
            @if (feedback.loading() && !feedback.items().length) {
              <app-skeleton label="Loading feedback" [rows]="3" />
            } @else if (feedback.error() && !feedback.items().length) {
              <app-empty-state framed tone="error" title="Feedback could not be loaded">
                <button matButton="outlined" type="button" (click)="feedback.reload()">
                  Retry
                </button>
              </app-empty-state>
            } @else if (!feedback.items().length) {
              <app-empty-state framed title="No app feedback yet" />
            } @else {
              <ul class="cards" aria-label="App feedback">
                @for (f of feedback.items(); track f.id) {
                  <li class="card">
                    <div class="flex flex-wrap items-start justify-between gap-2">
                      <p class="m-0 text-sm text-ink-soft">
                        {{ when(f.createdAt) }}{{ f.page ? ' · on ' + f.page : ''
                        }}{{ f.userUid ? ' · signed-in user' : '' }}
                      </p>
                      <app-pill [tone]="fTone(f.status)">{{ f.status }}</app-pill>
                    </div>
                    <p class="message">{{ f.message }}</p>
                    <mat-form-field class="status" subscriptSizing="dynamic">
                      <mat-label>Status</mat-label>
                      <mat-select
                        [value]="f.status"
                        (selectionChange)="setFeedbackStatus(f, $event.value)"
                        [disabled]="busy() === f.id"
                      >
                        <mat-option value="new">New</mat-option>
                        <mat-option value="reviewed">Reviewed</mat-option>
                        <mat-option value="done">Done</mat-option>
                      </mat-select>
                    </mat-form-field>
                  </li>
                }
              </ul>
              @if (!feedback.done()) {
                <button
                  matButton="outlined"
                  type="button"
                  class="justify-self-center"
                  (click)="feedback.more()"
                  [disabled]="feedback.loading()"
                >
                  {{ feedback.loading() ? 'Loading…' : 'Show older' }}
                </button>
              }
            }
          </div>
        </mat-tab>
      </mat-tab-group>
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
      max-width: 75ch;
    }
    .status {
      width: 11rem;
      margin-left: auto;
    }
  `,
})
export class AdminInboxPage {
  private readonly data = inject(AdminData);
  private readonly toast = inject(Toast);

  protected readonly filter = signal<QueryFilter>('open');
  protected readonly busy = signal<string | null>(null);
  protected readonly when = formatDateTime;
  protected readonly tel = telUrl;
  protected readonly wa = (phone: string | number | null | undefined) =>
    whatsappUrl(
      String(phone ?? '')
        .replace(/\D/g, '')
        .replace(/^(\d{10})$/, '91$1'),
    );

  /** Open enquiries are few: one status query, always loaded (drives the tab badge). */
  protected readonly open = resource({
    loader: async () =>
      newestFirst(await this.data.list<AdminQuery>('queries', { where: [['status', 'in', OPEN]] })),
  });
  /** Resolved and All: every enquiry, a page at a time. */
  protected readonly history = new Pager<AdminQuery>((after, size) =>
    this.data.list<AdminQuery>('queries', {
      orderBy: ['createdAt', 'desc'],
      startAfter: after,
      limit: size,
    }),
  );
  /** Names only; doctors change rarely, so the session copy is fine. */
  private readonly doctors = resource({
    loader: () => this.data.cachedList<LegacyDoctorDoc>('doctors'),
  });

  protected readonly feedback = new Pager<AppFeedback>((after, size) =>
    this.data.list<AppFeedback>('appFeedback', {
      orderBy: ['createdAt', 'desc'],
      startAfter: after,
      limit: size,
    }),
  );
  /** Counted on the server (one read), so the badge needs no feedback list. */
  private readonly newFeedbackCount = resource({
    loader: () => this.data.count('appFeedback', ['status', '==', 'new']),
  });

  protected readonly openCount = computed(() => this.open.value()?.length ?? 0);
  protected readonly newFeedback = computed(() => this.newFeedbackCount.value() ?? 0);

  protected readonly visible = computed(() => {
    const f = this.filter();
    if (f === 'open') return this.open.value() ?? [];
    const all = this.history.items();
    return f === 'all' ? all : all.filter((q) => q.status === 'resolved');
  });
  protected readonly listLoading = computed(() =>
    this.filter() === 'open'
      ? this.open.isLoading() && !this.open.hasValue()
      : this.history.loading() && !this.history.items().length,
  );
  protected readonly listError = computed(() =>
    this.filter() === 'open'
      ? this.open.error()
      : !this.history.items().length && this.history.error(),
  );

  constructor() {
    effect(() => {
      if (this.filter() !== 'open') this.history.start();
    });
  }

  protected retry(): void {
    if (this.filter() === 'open') this.open.reload();
    else this.history.reload();
  }

  protected doctorOf(q: AdminQuery): string | null {
    if (!q.doctorId) return null;
    const d = (valueOf(this.doctors) ?? []).find((x) => x.id === q.doctorId);
    return d ? doctorName(d) : 'a doctor';
  }
  protected qTone(s: QueryStatus): PillTone {
    return Q_TONE[s] ?? 'muted';
  }
  protected qLabel(s: QueryStatus): string {
    return Q_LABEL[s] ?? s;
  }
  protected fTone(s: AppFeedbackStatus): PillTone {
    return F_TONE[s] ?? 'muted';
  }

  protected async setQueryStatus(q: AdminQuery, status: QueryStatus): Promise<void> {
    if (!(await this.save(q.id, `queries/${q.id}`, { status, updatedAt: new Date() }))) return;
    // Update both lists in place rather than reading them again.
    this.history.patch(q.id, { status });
    this.open.update((list = []) => {
      const rest = list.filter((x) => x.id !== q.id);
      return OPEN.includes(status) ? newestFirst([...rest, { ...q, status }]) : rest;
    });
  }

  protected async setFeedbackStatus(f: AppFeedback, status: AppFeedbackStatus): Promise<void> {
    // Rules allow only status + updatedAt here.
    if (!(await this.save(f.id, `appFeedback/${f.id}`, { status, updatedAt: new Date() }))) return;
    this.feedback.patch(f.id, { status });
    const delta = (status === 'new' ? 1 : 0) - (f.status === 'new' ? 1 : 0);
    if (delta) this.newFeedbackCount.update((n) => Math.max(0, (n ?? 0) + delta));
  }

  private async save(id: string, path: string, data: Record<string, unknown>): Promise<boolean> {
    this.busy.set(id);
    try {
      await this.data.update(path, data);
      this.toast.ok('Status updated.');
      return true;
    } catch (err) {
      this.toast.error(err);
      return false;
    } finally {
      this.busy.set(null);
    }
  }
}
