import { expect, test } from './support/fixtures';
import { seed } from './support/seed';

const PAGES = [
  '/',
  '/treatments',
  '/doctors',
  '/clinics',
  '/prakriti',
  '/rx',
  '/faq',
  '/blog',
  '/privacy',
  '/terms',
];

test.beforeAll(async () => {
  await seed();
});

test('public pages render with a heading, the strict CSP, and no errors', async ({
  page,
  errors,
}) => {
  for (const path of PAGES) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
    expect(res?.headers()['content-security-policy'], path).toContain("frame-ancestors 'none'");
    await expect(page.locator('h1').first(), path).toBeVisible();
    // Prerendered HTML carries the per-page script policy (scripts/csp.mts).
    expect(await page.locator('meta[data-app-csp]').count(), path).toBe(1);
  }
  expect(errors).toEqual([]);
});

test('unknown pages show the not-found page', async ({ page }) => {
  await page.goto('/no-such-page');
  await expect(page.getByText(/not found|could not find/i).first()).toBeVisible();
});
