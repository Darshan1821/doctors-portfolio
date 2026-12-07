import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { ResponsiveImage } from './responsive-image';

export interface SignInRouteData {
  title: string;
  subtitle: string;
  /** Where to go after a successful sign-in. */
  next: string;
  /** Shown when the user is signed in but lacks the role. */
  deniedMessage: string;
  deniedLink?: { label: string; path: string };
}

/** Google sign-in page shared by the patient, doctor and admin areas. */
@Component({
  selector: 'app-sign-in-page',
  imports: [RouterLink, ResponsiveImage],
  template: `
    <main class="sign-in">
      <app-image name="home-bg" alt="" class="bg" [priority]="true" />
      <section class="card" aria-labelledby="sign-in-title">
        <app-image name="logo-mark" alt="" sizes="72px" class="mark" />
        <h1 id="sign-in-title">{{ data().title }}</h1>
        <p class="subtitle">{{ data().subtitle }}</p>

        @if (denied() && auth.isSignedIn()) {
          <p class="notice" role="status">{{ data().deniedMessage }}</p>
          @if (data().deniedLink; as link) {
            <a class="text-link" [routerLink]="link.path">{{ link.label }}</a>
          }
          <button type="button" class="google" (click)="signOut()">Use a different account</button>
        } @else {
          <button
            type="button"
            class="google"
            (click)="signIn()"
            [disabled]="busy()"
            [attr.aria-busy]="busy()"
          >
            <!-- Google "G" mark (brand colours, per Google sign-in guidelines). -->
            <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
            </svg>
            {{ busy() ? 'Signing in…' : 'Continue with Google' }}
          </button>
          <p class="hint">We only use your Google account to sign you in. Nothing is posted.</p>
        }

        @if (error(); as message) {
          <p class="error" role="alert">{{ message }}</p>
        }
        <a class="text-link" routerLink="/">← Back to website</a>
      </section>
    </main>
  `,
  styles: `
    .sign-in {
      position: relative;
      isolation: isolate;
      min-height: 100dvh;
      display: grid;
      place-items: center;
      padding: 1.5rem;
      overflow: hidden;
    }
    .bg {
      position: absolute;
      inset: 0;
      z-index: -1;
      opacity: 0.55;
    }
    .card {
      width: min(100%, 26rem);
      display: grid;
      justify-items: center;
      gap: 1rem;
      padding: 2.5rem 2rem 2rem;
      border-radius: var(--app-radius-lg);
      background: color-mix(in srgb, white 92%, transparent);
      box-shadow: 0 24px 60px -30px rgb(60 70 40 / 0.45);
      text-align: center;
    }
    .mark {
      width: 4.5rem;
      height: 3.6rem;
      --app-image-fit: contain;
    }
    h1 {
      margin: 0;
      font-size: 2.25rem;
      font-style: italic;
    }
    .subtitle {
      margin: 0;
      color: var(--app-ink-soft);
    }
    .google {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.75rem;
      width: 100%;
      min-height: 48px;
      margin-top: 0.5rem;
      padding: 0 1.25rem;
      border: 1px solid var(--mat-sys-outline);
      border-radius: var(--app-radius-pill);
      background: #fff;
      color: var(--app-ink);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
      transition:
        background var(--app-duration-short),
        border-color var(--app-duration-short);
    }
    .google:hover:not(:disabled) {
      background: var(--app-sand-light);
      border-color: var(--app-olive);
    }
    .google:focus-visible,
    .text-link:focus-visible {
      outline: 2px solid var(--app-olive-dark);
      outline-offset: 2px;
    }
    .google:disabled {
      cursor: progress;
      opacity: 0.7;
    }
    .hint {
      margin: 0;
      font-size: 0.875rem;
      color: var(--app-ink-soft);
    }
    .text-link {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding-inline: 0.5rem;
      color: var(--app-olive-dark);
      font-weight: 600;
      text-decoration: none;
    }
    .text-link:hover {
      text-decoration: underline;
      text-underline-offset: 4px;
    }
    .notice {
      margin: 0;
      padding: 0.75rem 1rem;
      border-radius: var(--app-radius-md);
      background: var(--app-sand-light);
      color: var(--app-ink);
    }
    .error {
      margin: 0;
      color: var(--mat-sys-error);
    }
  `,
})
export class SignInPage {
  protected readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly data = toSignal(this.route.data.pipe(map((d) => d as SignInRouteData)), {
    initialValue: this.route.snapshot.data as SignInRouteData,
  });
  protected readonly denied = toSignal(this.route.queryParamMap.pipe(map((p) => p.has('denied'))), {
    initialValue: false,
  });
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly returnTo = toSignal(this.route.queryParamMap.pipe(map((p) => p.get('next'))), {
    initialValue: null,
  });
  /** The page the guard stopped, if it is inside this area (never another site). */
  protected readonly nextPath = computed(() => {
    const base = this.data().next;
    const back = this.returnTo();
    return back && back.startsWith(`${base}/`) && !back.startsWith('//') ? back : base;
  });

  async signIn(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.signInWithGoogle();
      await this.router.navigateByUrl(this.nextPath());
    } catch {
      this.error.set('Sign-in was cancelled or failed. Please try again.');
    } finally {
      this.busy.set(false);
    }
  }

  async signOut(): Promise<void> {
    await this.auth.signOut();
    await this.router.navigate([], { queryParams: {} });
  }
}
