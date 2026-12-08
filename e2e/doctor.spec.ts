import { expect, signIn, test } from './support/fixtures';
import { get } from './support/emulator';
import { seed } from './support/seed';

test.beforeEach(async () => {
  await seed();
});

test('Today: calling in a waiting patient', async ({ page, errors }) => {
  await signIn(page, 'doctor', 'doctor@example.com');
  await page.goto('/doctor/today');
  await expect(page.getByText('Priya Shah').first()).toBeVisible();
  await page
    .getByRole('button', { name: /call in/i })
    .first()
    .click();
  await expect.poll(async () => (await get('appointments/a1'))?.['calledAt']).toBeTruthy();
  expect(errors).toEqual([]);
});

test('Insights summarise the period', async ({ page, errors }) => {
  await signIn(page, 'doctor', 'doctor@example.com');
  await page.goto('/doctor/insights');
  await expect(page.getByText('Visits done per week')).toBeVisible();
  await expect(page.locator('.tiles')).toContainText('1 booked');
  await page.getByRole('radio', { name: '4 weeks' }).click();
  await expect(page.locator('.chart .col')).toHaveCount(4);
  expect(errors).toEqual([]);
});
