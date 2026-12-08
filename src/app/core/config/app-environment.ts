import { InjectionToken } from '@angular/core';
import type { FirebaseOptions } from 'firebase/app';

export interface AppEnvironment {
  production: boolean;
  /** Connect Firestore/Auth to local emulators instead of production. */
  useEmulators: boolean;
  firebase: FirebaseOptions;
  /** Base URL of the Cloudflare Worker API (ADR-004). */
  workerApiUrl: string;
  turnstileSiteKey: string;
  /** Public origin used for canonical URLs, OG tags and the sitemap. */
  siteUrl: string;
  /**
   * Cloudflare Web Analytics site token (public; Cloudflare dashboard → Analytics &
   * Logs → Web Analytics → Add a site → the `token` in the snippet). Empty: off.
   */
  webAnalyticsToken?: string;
}

export const APP_ENVIRONMENT = new InjectionToken<AppEnvironment>('APP_ENVIRONMENT');
