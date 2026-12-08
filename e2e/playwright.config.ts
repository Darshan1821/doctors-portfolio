import { defineConfig } from '@playwright/test';

// Let tests route requests the service worker makes (the Worker API) too.
process.env['PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS'] = '1';

/**
 * End-to-end tests (P10). They run against an optimised build pointed at the
 * emulators (`npm run e2e:build`), served with the same headers as Firebase
 * Hosting (CSP included), plus the API Worker running locally.
 * Emulators must be running: `npm run e2e` starts them with `emulators:exec`.
 */
export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: process.env['CI'] ? 1 : 0,
  timeout: 60_000,
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4310',
    // Local runs use the installed Chrome; CI installs Playwright's Chromium.
    channel: process.env['CI'] ? undefined : 'chrome',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: 'npx wrangler dev --port 8787 --env-file ../../e2e/worker.env',
      cwd: '../workers/api',
      url: 'http://localhost:8787/health',
      reuseExistingServer: !process.env['CI'],
      timeout: 120_000,
    },
    {
      command: 'node support/serve.mjs ../dist/e2e/browser 4310',
      url: 'http://localhost:4310/',
      reuseExistingServer: !process.env['CI'],
    },
  ],
});
