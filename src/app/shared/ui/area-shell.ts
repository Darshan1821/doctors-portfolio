import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, computed, inject, input, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatListModule } from '@angular/material/list';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenav, MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LucideLogOut, LucideMenu } from '@lucide/angular';
import { map } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';

export interface NavItem {
  label: string;
  path: string;
}

/**
 * Signed-in layout for the patient, doctor and admin areas: side navigation on
 * desktop, a drawer on mobile. Inputs come from route data.
 */
@Component({
  selector: 'app-area-shell',
  imports: [
    MatSidenavModule,
    MatToolbarModule,
    MatListModule,
    MatButtonModule,
    MatMenuModule,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    LucideMenu,
    LucideLogOut,
  ],
  template: `
    <a class="skip-link" href="#main">Skip to content</a>
    <mat-sidenav-container class="container">
      <mat-sidenav
        #drawer
        [mode]="isHandset() ? 'over' : 'side'"
        [opened]="!isHandset()"
        class="sidenav"
      >
        <div class="brand">
          <span class="brand-name">Ayurveda Clinic</span>
          <span class="area">{{ areaLabel() }}</span>
        </div>
        <mat-nav-list aria-label="Section navigation">
          @for (item of nav(); track item.path) {
            <a
              mat-list-item
              [routerLink]="item.path"
              routerLinkActive
              #rla="routerLinkActive"
              [routerLinkActiveOptions]="{ exact: item.path === nav()[0].path }"
              [activated]="rla.isActive"
              (click)="closeOnHandset()"
              >{{ item.label }}</a
            >
          }
        </mat-nav-list>
      </mat-sidenav>

      <mat-sidenav-content>
        <mat-toolbar class="toolbar">
          @if (isHandset()) {
            <button
              matIconButton
              type="button"
              aria-label="Open navigation"
              (click)="drawer.toggle()"
            >
              <svg lucideMenu></svg>
            </button>
          }
          <span class="spacer"></span>
          @if (auth.user(); as user) {
            <button matButton type="button" [matMenuTriggerFor]="userMenu" class="user">
              @if (user.photoUrl) {
                <img
                  [src]="user.photoUrl"
                  alt=""
                  width="28"
                  height="28"
                  referrerpolicy="no-referrer"
                />
              }
              <span>{{ firstName() }}</span>
            </button>
            <mat-menu #userMenu="matMenu">
              <div class="menu-email" aria-hidden="true">{{ user.email }}</div>
              <button mat-menu-item type="button" (click)="signOut()">
                <svg lucideLogOut [size]="18"></svg> Sign out
              </button>
            </mat-menu>
          }
        </mat-toolbar>
        <main id="main" tabindex="-1" class="content">
          <router-outlet />
        </main>
      </mat-sidenav-content>
    </mat-sidenav-container>
  `,
  styles: `
    .container {
      min-height: 100dvh;
      background: var(--mat-sys-surface);
    }
    .sidenav {
      width: 16rem;
      border-right: 1px solid var(--mat-sys-outline-variant);
      background: var(--mat-sys-surface-container-low);
    }
    .brand {
      display: grid;
      padding: 1.25rem 1rem 0.75rem;
    }
    .brand-name {
      font-family: var(--app-font-display);
      font-size: 1.5rem;
      font-weight: 600;
      color: var(--app-olive-dark);
    }
    .area {
      font-size: 0.75rem;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--app-gold-text);
      font-weight: 700;
    }
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 2;
      background: color-mix(in srgb, var(--mat-sys-surface) 85%, transparent);
      backdrop-filter: blur(8px);
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    .spacer {
      flex: 1;
    }
    .user img {
      border-radius: 50%;
      margin-inline-end: 0.5rem;
      vertical-align: middle;
    }
    .menu-email {
      padding: 0.5rem 1rem;
      font-size: 0.8rem;
      color: var(--app-ink-soft);
    }
    .content {
      padding: var(--app-gutter);
      max-width: var(--app-content-max);
      margin-inline: auto;
      outline: none;
    }
    .skip-link {
      position: absolute;
      left: -999px;
      top: 0;
      z-index: 10;
      padding: 0.5rem 1rem;
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
    }
    .skip-link:focus {
      left: 0.5rem;
      top: 0.5rem;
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
  protected readonly firstName = computed(() => this.auth.user()?.name?.split(' ')[0] ?? 'Account');

  protected closeOnHandset(): void {
    if (this.isHandset()) this.drawer().close();
  }

  async signOut(): Promise<void> {
    await this.auth.signOut();
    await this.router.navigateByUrl(this.homePath());
  }
}
