import { AppEnvironment } from '../app/core/config/app-environment';

/**
 * Production configuration, shared by both environment files. (The build swaps
 * `environment.ts` for `environment.development.ts`, so the development file must
 * not import `./environment`: it would import itself.)
 * The Firebase web config is public by design; security comes from Firestore rules.
 */
export const baseEnvironment: AppEnvironment = {
  production: true,
  useEmulators: false,
  firebase: {
    apiKey: 'AIzaSyA56AqyTG58D9EH_uz_G0P6PyL_NrXUx0g',
    authDomain: 'dr-shreya-patel.firebaseapp.com',
    projectId: 'dr-shreya-patel',
    storageBucket: 'dr-shreya-patel.firebasestorage.app',
    messagingSenderId: '1068797111403',
    appId: '1:1068797111403:web:4e83da77a5565097ea552e',
  },
  // Cloudflare Worker (workers/api) and Turnstile widget (public site key).
  workerApiUrl: 'https://doctors-portfolio-api.doctors-portfolio.workers.dev',
  turnstileSiteKey: '0x4AAAAAAGjh4EEBZ-WMsbFB',
  siteUrl: 'https://dr-shreya-patel.web.app',
  // Cookie-free visitor counts on the public pages (core/analytics). Public token, not a secret.
  webAnalyticsToken: 'b50389e89ee84117b0a4be8f1d571bb1',
};
