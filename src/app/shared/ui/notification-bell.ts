import { Component, computed, inject, resource } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { Router } from '@angular/router';
import { LucideBell, LucideCheckCheck } from '@lucide/angular';
import { AuthStore } from '../../core/auth/auth.store';
import { FirestoreData } from '../../data/firestore-data';
import { valueOf } from '../resource-value';
import { Toast } from './toast';

/** `notifications/{uid}/items/{id}`, written by the Worker (PAT-40, DOC-34). */
export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  createdAt?: Date;
}

/** How many recent items the bell shows (and reads: one read each). */
const SHOWN = 15;
/** Opening the menu re-reads only if the list is older than this. */
const FRESH_MS = 60_000;

/** "5 min ago", "3 h ago", "Yesterday", then a date. */
export function ago(at: Date | undefined, now = new Date()): string {
  if (!at) return '';
  const min = Math.round((now.getTime() - new Date(at).getTime()) / 60_000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  if (h < 48) return 'Yesterday';
  return new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/**
 * Notification centre in the area toolbar. One small query when the area opens
 * and again when the menu is opened after a minute: no live listener, so an idle
 * tab costs nothing.
 */
@Component({
  selector: 'app-notification-bell',
  imports: [MatButtonModule, MatMenuModule, LucideBell, LucideCheckCheck],
  template: `
    <button
      matIconButton
      type="button"
      class="bell"
      [matMenuTriggerFor]="menu"
      (menuOpened)="opened()"
      [attr.aria-label]="unread() ? 'Notifications, ' + unread() + ' unread' : 'Notifications'"
    >
      <svg lucideBell [size]="22" aria-hidden="true"></svg>
      @if (unread()) {
        <span class="badge" aria-hidden="true">{{ unread() > 9 ? '9+' : unread() }}</span>
      }
    </button>
    <mat-menu #menu="matMenu" xPosition="before" class="notif-menu">
      <div class="head" (click)="$event.stopPropagation()" role="presentation">
        <span class="font-semibold">Notifications</span>
        @if (unread()) {
          <button matButton type="button" (click)="markAll()">
            <svg lucideCheckCheck matButtonIcon [size]="16" aria-hidden="true"></svg>Mark all read
          </button>
        }
      </div>
      @if (items.error()) {
        <p class="empty">Notifications could not be loaded.</p>
      } @else if (!rows().length) {
        <p class="empty">
          {{
            items.isLoading()
              ? 'Loading…'
              : 'Nothing yet. Updates about bookings and records appear here.'
          }}
        </p>
      } @else {
        @for (n of rows(); track n.id) {
          <button
            mat-menu-item
            type="button"
            class="item"
            [class.unread]="!n.read"
            (click)="open(n)"
          >
            <span class="dot" aria-hidden="true"></span>
            <span class="grid min-w-0 gap-0.5 text-left">
              <span class="title">
                @if (!n.read) {
                  <span class="sr-only">Unread: </span>
                }
                {{ n.title }}
              </span>
              @if (n.body) {
                <span class="body">{{ n.body }}</span>
              }
              <span class="when">{{ when(n.createdAt) }}</span>
            </span>
          </button>
        }
      }
    </mat-menu>
  `,
  styles: `
    .bell {
      position: relative;
    }
    .badge {
      position: absolute;
      top: 4px;
      right: 2px;
      min-width: 1.125rem;
      height: 1.125rem;
      padding: 0 0.25rem;
      border-radius: 999px;
      background: var(--app-gold-text, #8a6a1f);
      color: #fff;
      font-size: 0.6875rem;
      font-weight: 700;
      line-height: 1.125rem;
      text-align: center;
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      min-height: 3rem;
      padding: 0 0.5rem 0 1rem;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    .empty {
      max-width: 20rem;
      margin: 0;
      padding: 1.25rem 1rem;
      color: var(--app-ink-soft);
      font-size: 0.875rem;
    }
    .item {
      height: auto !important;
      min-height: 4rem;
      padding-top: 0.625rem !important;
      padding-bottom: 0.625rem !important;
      white-space: normal;
      line-height: 1.35;
    }
    .item ::ng-deep .mat-mdc-menu-item-text {
      display: flex;
      align-items: flex-start;
      gap: 0.625rem;
    }
    .dot {
      flex: none;
      width: 0.5rem;
      height: 0.5rem;
      margin-top: 0.4rem;
      border-radius: 50%;
    }
    .unread .dot {
      background: var(--app-olive);
    }
    .title {
      font-weight: 500;
    }
    .unread .title {
      font-weight: 700;
    }
    .body {
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      font-size: 0.8125rem;
      color: var(--app-ink-soft);
    }
    .when {
      font-size: 0.75rem;
      color: var(--app-ink-soft);
    }
    ::ng-deep .notif-menu.mat-mdc-menu-panel {
      width: min(24rem, calc(100vw - 1.5rem));
      max-width: none;
      max-height: min(32rem, calc(100dvh - 6rem));
    }
  `,
})
export class NotificationBell {
  private readonly auth = inject(AuthStore);
  private readonly data = inject(FirestoreData);
  private readonly router = inject(Router);
  private readonly toast = inject(Toast);
  protected readonly when = ago;
  private loadedAt = 0;

  private readonly uid = computed(() => this.auth.user()?.uid);
  protected readonly items = resource({
    params: () => this.uid(),
    loader: async ({ params: uid }) => {
      this.loadedAt = Date.now();
      return this.data.list<AppNotification>(`notifications/${uid}/items`, {
        orderBy: ['createdAt', 'desc'],
        limit: SHOWN,
      });
    },
  });
  protected readonly rows = computed(() => valueOf(this.items) ?? []);
  protected readonly unread = computed(() => this.rows().filter((n) => !n.read).length);

  protected opened(): void {
    if (Date.now() - this.loadedAt > FRESH_MS) this.items.reload();
  }

  protected async open(n: AppNotification): Promise<void> {
    if (!n.read) void this.markRead([n]);
    if (n.link) await this.router.navigateByUrl(n.link);
  }

  protected async markAll(): Promise<void> {
    await this.markRead(this.rows().filter((n) => !n.read));
  }

  private async markRead(list: AppNotification[]): Promise<void> {
    const uid = this.uid();
    if (!uid || !list.length) return;
    const ids = new Set(list.map((n) => n.id));
    // Show it at once; the writes follow.
    this.items.update((rows) => rows?.map((n) => (ids.has(n.id) ? { ...n, read: true } : n)));
    try {
      await Promise.all(
        list.map((n) => this.data.update(`notifications/${uid}/items/${n.id}`, { read: true })),
      );
    } catch (err) {
      this.toast.error(err, 'Could not mark as read.');
      this.items.reload();
    }
  }
}
