import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { LucideSearch } from '@lucide/angular';
import { AuthStore } from '../../../core/auth/auth.store';
import { Confirm } from '../../../shared/ui/confirm-dialog';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Skeleton } from '../../../shared/ui/skeleton';
import { AdminApi } from '../data/admin-api';
import { AdminUser } from '../data/admin-models';
import { PortalPage } from '../../../shared/ui/portal-page';
import { formatDateTime } from '../../../shared/ui/format';
import { Pill } from '../../../shared/ui/pill';
import { Toast, errorMessage } from '../../../shared/ui/toast';

/**
 * ADM-10: sign-in accounts and their roles (name, email, last sign-in only; no
 * health data). Admin access is granted/revoked through the Worker and audited.
 */
@Component({
  selector: 'app-admin-users',
  imports: [
    PortalPage,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    Pill,
    Skeleton,
    EmptyState,
    LucideSearch,
  ],
  template: `
    <app-portal-page
      title="Users"
      description="Everyone who has signed in. Give admin access only to people who run the clinic."
    >
      <mat-form-field class="search" subscriptSizing="dynamic">
        <mat-label>Search by name or email</mat-label>
        <svg lucideSearch matPrefix [size]="18" class="ml-3" aria-hidden="true"></svg>
        <input matInput type="search" [ngModel]="search()" (ngModelChange)="search.set($event)" />
      </mat-form-field>

      @if (loading() && !users().length) {
        <app-skeleton label="Loading users" [rows]="5" />
      } @else if (error()) {
        <app-empty-state framed tone="error" title="Users could not be loaded" [message]="error()">
          <button matButton="outlined" type="button" (click)="load()">Retry</button>
        </app-empty-state>
      } @else if (!visible().length) {
        <app-empty-state framed title="No matching users" />
      } @else {
        <ul class="list" aria-label="Users">
          @for (u of visible(); track u.uid) {
            <li class="row">
              @if (u.photoUrl) {
                <img
                  [src]="u.photoUrl"
                  alt=""
                  width="40"
                  height="40"
                  class="avatar"
                  referrerpolicy="no-referrer"
                />
              } @else {
                <span class="avatar initials" aria-hidden="true">{{ initials(u) }}</span>
              }
              <div class="grid min-w-0 flex-1 gap-0.5">
                <span class="truncate font-semibold">{{ u.name || u.email || u.uid }}</span>
                <span class="truncate text-sm text-ink-soft">{{ u.email }}</span>
                <span class="text-xs text-ink-soft">Last sign-in {{ when(u.lastLoginAt) }}</span>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                @if (u.admin) {
                  <app-pill tone="info">Admin</app-pill>
                }
                @if (u.doctor) {
                  <app-pill tone="success">Doctor</app-pill>
                }
                @if (u.disabled) {
                  <app-pill tone="danger">Disabled</app-pill>
                }
                @if (u.uid !== me()) {
                  <button
                    matButton
                    type="button"
                    [disabled]="busy() === u.uid"
                    (click)="toggleAdmin(u)"
                  >
                    {{ u.admin ? 'Remove admin' : 'Make admin' }}
                  </button>
                } @else {
                  <span class="text-sm text-ink-soft">You</span>
                }
              </div>
            </li>
          }
        </ul>
        @if (nextPage()) {
          <button
            matButton="outlined"
            type="button"
            class="justify-self-start"
            [disabled]="loading()"
            (click)="load(true)"
          >
            {{ loading() ? 'Loading…' : 'Load more' }}
          </button>
        }
      }
    </app-portal-page>
  `,
  styles: `
    .search {
      max-width: 28rem;
    }
    .list {
      display: grid;
      margin: 0;
      padding: 0;
      list-style: none;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-lg);
      background: #fff;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem 1rem;
      padding: 0.75rem 1rem;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    .row:last-child {
      border-bottom: 0;
    }
    .avatar {
      width: 40px;
      height: 40px;
      border-radius: 50%;
      flex-shrink: 0;
    }
    .initials {
      display: grid;
      place-items: center;
      background: var(--app-sand-light);
      color: var(--app-olive-dark);
      font-weight: 700;
    }
  `,
})
export class AdminUsersPage {
  private readonly api = inject(AdminApi);
  private readonly confirm = inject(Confirm);
  private readonly toast = inject(Toast);
  private readonly auth = inject(AuthStore);
  protected readonly me = computed(() => this.auth.user()?.uid);

  protected readonly users = signal<AdminUser[]>([]);
  protected readonly nextPage = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly busy = signal<string | null>(null);
  protected readonly search = signal('');
  protected readonly when = formatDateTime;

  protected readonly visible = computed(() => {
    const q = this.search().trim().toLowerCase();
    const list = [...this.users()].sort(
      (a, b) =>
        Number(b.admin) - Number(a.admin) ||
        Number(b.doctor) - Number(a.doctor) ||
        (b.lastLoginAt ?? '').localeCompare(a.lastLoginAt ?? ''),
    );
    return q
      ? list.filter((u) => `${u.name ?? ''} ${u.email ?? ''}`.toLowerCase().includes(q))
      : list;
  });

  constructor() {
    void this.load();
  }

  protected initials(u: AdminUser): string {
    return (u.name || u.email || '?')
      .split(/[\s@.]+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? '')
      .join('');
  }

  protected async load(more = false): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const page = await this.api.listUsers(more ? (this.nextPage() ?? undefined) : undefined);
      this.users.update((list) => (more ? [...list, ...page.users] : page.users));
      this.nextPage.set(page.nextPageToken);
    } catch (err) {
      this.error.set(errorMessage(err, 'Please try again.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected async toggleAdmin(u: AdminUser): Promise<void> {
    const grant = !u.admin;
    const who = u.name || u.email || 'this user';
    const ok = await this.confirm.ask(
      grant
        ? {
            title: `Make ${who} an admin?`,
            message:
              'They can approve doctors, edit clinics, treatments and site settings, and manage admins. They cannot see patient records.',
            confirmLabel: 'Make admin',
          }
        : {
            title: `Remove admin access from ${who}?`,
            message: 'They are signed out and lose access to the admin area.',
            confirmLabel: 'Remove admin',
            destructive: true,
          },
    );
    if (!ok) return;
    this.busy.set(u.uid);
    try {
      await this.api.setAdmin(u.uid, grant);
      this.users.update((list) => list.map((x) => (x.uid === u.uid ? { ...x, admin: grant } : x)));
      this.toast.ok(grant ? `${who} is now an admin.` : `${who} is no longer an admin.`);
    } catch (err) {
      this.toast.error(err);
    } finally {
      this.busy.set(null);
    }
  }
}
