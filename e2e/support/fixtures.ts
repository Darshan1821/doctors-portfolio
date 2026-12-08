import { Page, test as base, expect } from '@playwright/test';

/** The build talks to the production Worker URL; tests send it to `wrangler dev`. */
const WORKER = 'https://doctors-portfolio-api.doctors-portfolio.workers.dev';

/** Noise that is not a defect (offline probes, the browser's own messages). */
const IGNORED = [/favicon/, /font-size:0/, /ERR_INTERNET_DISCONNECTED/, /status of 504/];

export const test = base.extend<{ errors: string[] }>({
  context: async ({ context }, use) => {
    await context.route(`${WORKER}/**`, async (route) => {
      const url = route.request().url().replace(WORKER, 'http://localhost:8787');
      await route.fulfill({ response: await route.fetch({ url }) });
    });
    await use(context);
  },
  // Console errors and CSP violations on any page of the test; asserted empty after it.
  errors: async ({ context }, use) => {
    const errors: string[] = [];
    const watch = (p: Page) => {
      p.on('console', (m) => m.type() === 'error' && errors.push(`${p.url()} :: ${m.text()}`));
      p.on('pageerror', (e) => errors.push(`${p.url()} :: ${e.message}`));
    };
    context.pages().forEach(watch);
    context.on('page', watch);
    await use(errors);
    expect(errors.filter((e) => !IGNORED.some((r) => r.test(e)))).toEqual([]);
  },
});

export { expect };

/** Signs in through the Auth emulator's Google pop-up. */
export async function signIn(page: Page, area: 'patient' | 'doctor', email: string): Promise<void> {
  await page.goto(`/${area}/sign-in`);
  const [popup] = await Promise.all([
    page.context().waitForEvent('page'),
    page
      .getByRole('button', { name: /google/i })
      .first()
      .click(),
  ]);
  await popup.waitForLoadState();
  const existing = popup.getByText(email);
  if (await existing.count()) await existing.first().click();
  else {
    await popup.getByText(/add new account/i).click();
    await popup.locator('#email-input').fill(email);
    await popup.getByRole('button', { name: /sign in/i }).click();
  }
  await page.waitForURL((u) => !u.pathname.endsWith('/sign-in'), { timeout: 20_000 });
}
