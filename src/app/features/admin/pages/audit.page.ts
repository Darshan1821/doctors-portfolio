import { Component, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Skeleton } from '../../../shared/ui/skeleton';
import { AdminData } from '../../../data/admin-data';
import { AuditEntry } from '../data/admin-models';
import { PortalPage } from '../../../shared/ui/portal-page';
import { formatDateTime } from '../../../shared/ui/format';

const ACTIONS: Record<string, string> = {
  'doctor.approve': 'approved doctor',
  'doctor.reject': 'rejected application of',
  'doctor.suspend': 'suspended',
  'doctor.reinstate': 'reinstated',
  'admin.grant': 'made admin:',
  'admin.revoke': 'removed admin access from',
};

const PAGE = 50;

/** ADM-11: who changed roles or approvals, and when. Written only by the Worker. */
@Component({
  selector: 'app-admin-audit',
  imports: [PortalPage, MatButtonModule, Skeleton, EmptyState],
  template: `
    <app-portal-page
      title="Audit log"
      description="Every approval, suspension and admin change, newest first. Entries cannot be edited."
    >
      @if (log.isLoading() && !log.hasValue()) {
        <app-skeleton label="Loading audit log" [rows]="6" />
      } @else if (log.error()) {
        <app-empty-state framed tone="error" title="The audit log could not be loaded">
          <button matButton="outlined" type="button" (click)="log.reload()">Retry</button>
        </app-empty-state>
      } @else if (!log.value()?.length) {
        <app-empty-state
          framed
          title="Nothing recorded yet"
          message="Approvals and role changes will be listed here."
        />
      } @else {
        <ol class="log" aria-label="Audit entries">
          @for (e of log.value(); track e.id) {
            <li class="entry">
              <time class="when">{{ when(e.at) }}</time>
              <p class="m-0">
                <strong>{{ e.actorEmail || e.actorUid }}</strong>
                {{ action(e.action) }}
                <strong>{{ e.targetLabel || e.targetId }}</strong>
              </p>
              @if (reason(e); as r) {
                <p class="m-0 text-sm text-ink-soft">Reason: {{ r }}</p>
              }
            </li>
          }
        </ol>
        @if ((log.value()?.length ?? 0) >= size()) {
          <button
            matButton="outlined"
            type="button"
            class="justify-self-start"
            (click)="size.set(size() + 50)"
          >
            Show older entries
          </button>
        }
      }
    </app-portal-page>
  `,
  styles: `
    .log {
      display: grid;
      margin: 0;
      padding: 0;
      list-style: none;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
    }
    .entry {
      display: grid;
      gap: 0.25rem;
      padding: 0.875rem 1rem;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    .entry:last-child {
      border-bottom: 0;
    }
    .when {
      font-size: 0.8rem;
      color: var(--app-ink-soft);
    }
  `,
})
export class AdminAuditPage {
  private readonly data = inject(AdminData);
  protected readonly size = signal(PAGE);
  protected readonly when = formatDateTime;

  protected readonly log = resource({
    params: () => this.size(),
    loader: ({ params }) =>
      this.data.list<AuditEntry>('auditLog', { orderBy: ['at', 'desc'], limit: params }),
  });

  protected action(a: string): string {
    return ACTIONS[a] ?? a;
  }

  protected reason(e: AuditEntry): string | null {
    const r = e.details?.['reason'];
    return typeof r === 'string' ? r : null;
  }
}
