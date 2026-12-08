import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, computed, inject, input, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenav, MatSidenavModule } from '@angular/material/sidenav';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import {
  LucideChevronDown,
  LucideDynamicIcon,
  LucideExternalLink,
  LucideIcon,
  LucideLogOut,
  LucideMenu,
} from '@lucide/angular';
import { map } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { NotificationBell } from './notification-bell';

export interface NavItem {
  label: string;
  path: string;
  icon?: LucideIcon;
}

/**
 * Signed-in layout for the patient, doctor and admin areas: side navigation on
 * desktop, a drawer on mobile. Inputs come from route data.
 */
@Component({
  selector: 'app-area-shell',
  imports: [
    MatSidenavModule,
    MatButtonModule,
    MatMenuModule,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    LucideMenu,
    LucideLogOut,
    LucideChevronDown,
    LucideExternalLink,
    LucideDynamicIcon,
    NotificationBell,
  ],
  template: `
    <a class="skip-link" href="#main">Skip to content</a>
    <mat-sidenav-container class="shell">
      <mat-sidenav
        #drawer
        [mode]="isHandset() ? 'over' : 'side'"
        [opened]="!isHandset()"
        class="sidenav"
      >
        <div class="brand">
          <img src="/images/logo-mark-96.webp" alt="" width="40" height="32" class="brand-mark" />
          <div class="grid">
            <span class="brand-name">Ayurveda Clinic</span>
            <span class="area">{{ areaLabel() }}</span>
          </div>
        </div>
        <nav aria-label="Section navigation" class="nav">
          @for (item of nav(); track item.path) {
            <a
              class="nav-item"
              [routerLink]="item.path"
              routerLinkActive="active"
              ariaCurrentWhenActive="page"
              [routerLinkActiveOptions]="{ exact: item.path === nav()[0].path }"
              (click)="closeOnHandset()"
            >
              @if (item.icon) {
                <svg [lucideIcon]="item.icon" [size]="20" aria-hidden="true"></svg>
              }
              <span>{{ item.label }}</span>
            </a>
          }
        </nav>
        <div class="side-foot">
          <a class="nav-item" [href]="homePath()" target="_blank" rel="noopener">
            <svg lucideExternalLink [size]="20" aria-hidden="true"></svg>
            <span>View website</span>
          </a>
        </div>
      </mat-sidenav>

      <mat-sidenav-content class="main-col">
        <header class="toolbar">
          @if (isHandset()) {
            <button
              matIconButton
              type="button"
              aria-label="Open navigation"
              (click)="drawer.toggle()"
            >
              <svg lucideMenu [size]="22" aria-hidden="true"></svg>
            </button>
            <span class="toolbar-title">{{ areaLabel() }}</span>
          }
          <span class="spacer"></span>
          @if (auth.user(); as user) {
            <app-notification-bell />
            <button
              type="button"
              class="user"
              [matMenuTriggerFor]="userMenu"
              [attr.aria-label]="'Account menu for ' + (user.name || user.email)"
            >
              @if (user.photoUrl) {
                <img
                  [src]="user.photoUrl"
                  alt=""
                  width="32"
                  height="32"
                  class="avatar"
                  referrerpolicy="no-referrer"
                />
              } @else {
                <span class="avatar initial" aria-hidden="true">{{ initial() }}</span>
              }
              <span class="user-name">{{ firstName() }}</span>
              <svg lucideChevronDown [size]="16" aria-hidden="true"></svg>
            </button>
            <mat-menu #userMenu="matMenu" xPosition="before">
              <div class="menu-email">{{ user.email }}</div>
              <button mat-menu-item type="button" (click)="signOut()">
                <svg lucideLogOut matMenuItemIcon [size]="18" aria-hidden="true"></svg>
                <span>Sign out</span>
              </button>
            </mat-menu>
          }
        </header>
        <main id="main" tabindex="-1" class="content">
          <router-outlet />
        </main>
      </mat-sidenav-content>
    </mat-sidenav-container>
  `,
  styles: `
    :host {
      display: block;
    }
    .shell {
      min-height: 100dvh;
      background: var(--mat-sys-surface);
      /* Square drawer edge; Material 3 rounds it by default. */
      --mat-sidenav-container-shape: 0;
      --mat-sidenav-container-width: 16rem;
    }
    .sidenav {
      display: flex;
      flex-direction: column;
      width: 16rem;
      border-right: 1px solid var(--mat-sys-outline-variant);
      background: var(--mat-sys-surface-container-low);
    }
    .sidenav ::ng-deep .mat-drawer-inner-container {
      display: flex;
      flex-direction: column;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      height: 4rem;
      padding: 0 1.25rem;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    .brand-mark {
      width: 40px;
      height: 32px;
      object-fit: contain;
    }
    .brand-name {
      font-family: var(--app-font-display);
      font-size: 1.25rem;
      font-weight: 600;
      line-height: 1.1;
      color: var(--app-olive-dark);
    }
    .area {
      font-size: 0.75rem;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--app-gold-text);
      font-weight: 700;
    }
    .nav {
      display: grid;
      gap: 2px;
      padding: 0.75rem;
    }
    .nav-item {
      position: relative;
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-height: 44px;
      padding: 0 0.875rem;
      border-radius: var(--app-radius-md, 12px);
      color: var(--app-ink);
      font-weight: 500;
      text-decoration: none;
      transition:
        background-color 150ms ease,
        color 150ms ease;
    }
    .nav-item svg {
      flex-shrink: 0;
      color: var(--app-ink-soft);
    }
    .nav-item:hover {
      background: color-mix(in srgb, var(--app-olive) 8%, transparent);
    }
    .nav-item:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 2px;
    }
    .nav-item.active {
      background: #fff;
      color: var(--app-olive-dark);
      font-weight: 700;
      box-shadow: 0 1px 2px rgb(0 0 0 / 6%);
    }
    .nav-item.active svg {
      color: var(--app-olive);
    }
    .nav-item.active::before {
      content: '';
      position: absolute;
      left: 0;
      top: 10px;
      bottom: 10px;
      width: 3px;
      border-radius: 0 3px 3px 0;
      background: var(--app-gold, #c9a24a);
    }
    .side-foot {
      margin-top: auto;
      padding: 0.75rem;
      border-top: 1px solid var(--mat-sys-outline-variant);
    }
    .main-col {
      display: flex;
      flex-direction: column;
    }
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 2;
      display: flex;
      align-items: center;
      gap: 0.5rem;
      height: 4rem;
      padding: 0 1rem;
      background: color-mix(in srgb, var(--mat-sys-surface) 90%, transparent);
      backdrop-filter: blur(8px);
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    @media (min-width: 768px) {
      .toolbar {
        padding: 0 2rem;
      }
    }
    .toolbar-title {
      font-family: var(--app-font-display);
      font-size: 1.25rem;
      font-weight: 600;
      color: var(--app-olive-dark);
    }
    .spacer {
      flex: 1;
    }
    .user {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 44px;
      padding: 0.25rem 0.75rem 0.25rem 0.25rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 999px;
      background: #fff;
      color: var(--app-ink);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
      transition: border-color 150ms ease;
    }
    .user:hover {
      border-color: var(--app-olive);
    }
    .user:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 2px;
    }
    .avatar {
      display: inline-block;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      object-fit: cover;
    }
    .initial {
      display: inline-grid;
      place-items: center;
      background: var(--app-olive);
      color: #fff;
      font-size: 0.875rem;
    }
    svg[matMenuItemIcon] {
      flex-shrink: 0;
      margin-right: 0.75rem;
      color: var(--app-ink-soft);
    }
    .menu-email {
      padding: 0.5rem 1rem;
      font-size: 0.8rem;
      color: var(--app-ink-soft);
    }
    .content {
      flex: 1;
      width: 100%;
      outline: none;
    }
    .skip-link {
      position: absolute;
      left: -999px;
      top: 0;
      z-index: 10;
      padding: 0.75rem 1rem;
      min-height: 44px;
      border-radius: var(--app-radius-md);
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
    }
    .skip-link:focus {
      left: 0.5rem;
      top: 0.5rem;
    }
    @media (prefers-reduced-motion: reduce) {
      .nav-item,
      .user {
        transition: none;
      }
    }
  `,
})
export class AreaShell {
  readonly areaLabel = input.required<string>();
  readonly nav = input.required<NavItem[]>();
  readonly homePath = input('/');

  protected readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly drawer = viewChild.required<MatSidenav>('drawer');

  protected readonly isHandset = toSignal(
    inject(BreakpointObserver)
      .observe('(max-width: 959.98px)')
      .pipe(map((s) => s.matches)),
    { initialValue: false },
  );
  protected readonly initial = computed(() =>
    (this.auth.user()?.name || this.auth.user()?.email || '?').charAt(0).toUpperCase(),
  );
  protected readonly firstName = computed(() => this.auth.user()?.name?.split(' ')[0] ?? 'Account');

  protected closeOnHandset(): void {
    if (this.isHandset()) this.drawer().close();
  }

  async signOut(): Promise<void> {
    await this.auth.signOut();
    await this.router.navigateByUrl(this.homePath());
  }
}
