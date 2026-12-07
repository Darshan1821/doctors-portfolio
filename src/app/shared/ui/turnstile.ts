import {
  Component,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  inject,
  input,
  model,
  DestroyRef,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { APP_ENVIRONMENT } from '../../core/config/app-environment';

interface TurnstileApi {
  render(el: HTMLElement, options: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.async = true;
    script.onload = () =>
      window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile missing'));
    script.onerror = () => {
      loading = null;
      reject(new Error('Turnstile failed to load'));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/**
 * Cloudflare Turnstile spam check (free). Usually invisible: it only shows a
 * checkbox when Cloudflare is unsure. Renders nothing without a site key or on the server.
 * The script loads only when a form with this widget is shown.
 */
@Component({
  selector: 'app-turnstile',
  template: '',
  host: { class: 'block min-h-0' },
})
export class Turnstile {
  /** The current single-use token, or '' while none is valid. */
  readonly token = model('');
  readonly action = input<string>('form');

  private readonly siteKey = inject(APP_ENVIRONMENT).turnstileSiteKey;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private api: TurnstileApi | null = null;
  private widgetId: string | null = null;

  /** Whether forms must wait for a token. */
  readonly enabled = this.siteKey !== '' && isPlatformBrowser(inject(PLATFORM_ID));

  constructor() {
    if (!this.enabled) return;
    afterNextRender(async () => {
      try {
        this.api = await loadTurnstile();
        this.widgetId = this.api.render(this.host.nativeElement, {
          sitekey: this.siteKey,
          action: this.action(),
          appearance: 'interaction-only',
          theme: 'light',
          callback: (t: string) => this.token.set(t),
          'expired-callback': () => this.token.set(''),
          'error-callback': () => this.token.set(''),
        });
      } catch {
        this.token.set('');
      }
    });
    inject(DestroyRef).onDestroy(() => {
      if (this.api && this.widgetId) this.api.remove(this.widgetId);
    });
  }

  /** Tokens are single-use: call after every submission. */
  reset(): void {
    this.token.set('');
    if (this.api && this.widgetId) this.api.reset(this.widgetId);
  }
}
