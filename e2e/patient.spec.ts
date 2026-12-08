import { expect, signIn, test } from './support/fixtures';
import { get } from './support/emulator';
import { World, seed } from './support/seed';

let world: World;
test.beforeEach(async () => {
  world = await seed();
});

test('Prakriti quiz result can be saved to the profile', async ({ page, errors }) => {
  await signIn(page, 'patient', 'priya@example.com');
  await page.goto('/prakriti');
  // Mostly Pitta answers.
  const picks = [1, 1, 0, 1, 1, 1, 0, 1, 1, 2, 1, 0, 1, 2];
  for (const [i, pick] of picks.entries()) {
    await expect(page.getByText(`Question ${i + 1} of 14`)).toBeVisible();
    await page.locator('.option input').nth(pick).check();
  }
  await expect(page.getByText('Your likely Prakriti')).toBeVisible();
  await expect(page.locator('.result h2')).toHaveText('Pitta');
  await page.getByRole('link', { name: 'Save to my profile' }).click();
  await page.getByRole('button', { name: 'Save to my profile' }).click();
  await expect(page.getByRole('link', { name: 'Retake the quiz' })).toBeVisible();
  const p = await get(`patients/${world.patientUid}`);
  expect(p?.['prakriti']).toBe('Pitta');
  expect(errors).toEqual([]);
});

test("the patient sees today's visit on the dashboard", async ({ page }) => {
  await signIn(page, 'patient', 'priya@example.com');
  await page.goto('/patient/appointments');
  await expect(page.getByText('Dr. Shreya Patel').first()).toBeVisible();
});
