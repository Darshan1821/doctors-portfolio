import { Component, computed, inject, resource, signal } from '@angular/core';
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

const newestFirst = <T extends { createdAt?: Date }>(list: T[]) =>
  list.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));

/** ADM-6 / ADM-7: website enquiries and app feedback. Sorted newest first. */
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
      <mat-tab-group mat-stretch-tabs="false" animationDuration="150ms">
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

            @if (queries.isLoading() && !queries.hasValue()) {
              <app-skeleton label="Loading enquiries" [rows]="4" />
            } @else if (queries.error()) {
              <app-empty-state framed tone="error" title="Enquiries could not be loaded">
                <button matButton="outlined" type="button" (click)="queries.reload()">Retry</button>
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
          </div>
        </mat-tab>

        <mat-tab [label]="'App feedback' + (newFeedback() ? ' (' + newFeedback() + ')' : '')">
          <div class="grid gap-4 pt-5">
            @if (feedback.isLoading() && !feedback.hasValue()) {
              <app-skeleton label="Loading feedback" [rows]="3" />
            } @else if (feedback.error()) {
              <app-empty-state framed tone="error" title="Feedback could not be loaded">
                <button matButton="outlined" type="button" (click)="feedback.reload()">
                  Retry
                </button>
              </app-empty-state>
            } @else if (!feedback.value()?.length) {
              <app-empty-state framed title="No app feedback yet" />
            } @else {
              <ul class="cards" aria-label="App feedback">
                @for (f of feedback.value(); track f.id) {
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

  protected readonly queries = resource({
    loader: async () => {
      const [list, doctors] = await Promise.all([
        this.data.list<AdminQuery>('queries'),
        this.data.list<LegacyDoctorDoc>('doctors'),
      ]);
      return { list: newestFirst(list), doctors };
    },
  });
  protected readonly feedback = resource({
    loader: async () => newestFirst(await this.data.list<AppFeedback>('appFeedback')),
  });

  protected readonly openCount = computed(
    () => (this.queries.value()?.list ?? []).filter((q) => q.status !== 'resolved').length,
  );
  protected readonly newFeedback = computed(
    () => (this.feedback.value() ?? []).filter((f) => f.status === 'new').length,
  );
  protected readonly visible = computed(() => {
    const all = this.queries.value()?.list ?? [];
    const f = this.filter();
    if (f === 'all') return all;
    return all.filter((q) =>
      f === 'resolved' ? q.status === 'resolved' : q.status !== 'resolved',
    );
  });

  protected doctorOf(q: AdminQuery): string | null {
    if (!q.doctorId) return null;
    const d = this.queries.value()?.doctors.find((x) => x.id === q.doctorId);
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

  protected setQueryStatus(q: AdminQuery, status: QueryStatus): Promise<void> {
    return this.save(q.id, `queries/${q.id}`, { status, updatedAt: new Date() }, () =>
      this.queries.reload(),
    );
  }

  protected setFeedbackStatus(f: AppFeedback, status: AppFeedbackStatus): Promise<void> {
    // Rules allow only status + updatedAt here.
    return this.save(f.id, `appFeedback/${f.id}`, { status, updatedAt: new Date() }, () =>
      this.feedback.reload(),
    );
  }

  private async save(id: string, path: string, data: Record<string, unknown>, reload: () => void) {
    this.busy.set(id);
    try {
      await this.data.update(path, data);
      this.toast.ok('Status updated.');
    } catch (err) {
      this.toast.error(err);
    } finally {
      this.busy.set(null);
      reload();
    }
  }
}
