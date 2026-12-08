import { SAMPLE_CONTENT, defaultTemplate } from '../src/app/data/clinical/rx';
import { expect, signIn, test } from './support/fixtures';
import { istDay, put } from './support/emulator';
import { World, seed } from './support/seed';

let world: World;
test.beforeEach(async () => {
  world = await seed();
  const layout = defaultTemplate({
    doctor: { firstName: 'Shreya', lastName: 'Patel', qualifications: ['BAMS'] },
    clinic: { name: 'Vakhariya Ayurveda', location: { city: 'Surat' }, phone: '0261 555 0101' },
  });
  for (const [id, days] of [
    ['r1', -20],
    ['r2', -5],
  ] as const)
    await put(`prescriptions/${id}`, {
      status: 'final',
      doctorUid: world.doctorUid,
      doctorId: 'd1',
      doctorName: 'Dr. Shreya Patel',
      patientId: world.patientUid,
      patientAccountUid: world.patientUid,
      patientName: 'Priya Shah',
      appointmentId: null,
      location: 'c1',
      locationName: 'Vakhariya Ayurveda',
      date: istDay(days),
      content: SAMPLE_CONTENT,
      version: 1,
      verifyCode: id === 'r1' ? 'AAAA-BBBB' : 'CCCC-DDDD',
      layout,
      finalizedAt: new Date(),
    });
});

test('installable app keeps the newest prescription for offline use', async ({ page, context }) => {
  await signIn(page, 'patient', 'priya@example.com');
  const manifest = await page.evaluate(async () => {
    const href = document.querySelector<HTMLLinkElement>('link[rel=manifest]')!.href;
    return (await fetch(href)).json();
  });
  expect(manifest.start_url).toBe('/patient');

  // Wait for the service worker to control the page.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 45_000 });

  await page.goto('/patient/records');
  await page.locator('a.row').first().click();
  await expect(page).toHaveURL(/records\/rx\/r2/);
  await expect(page.locator('app-rx-sheet')).toBeVisible();

  await context.setOffline(true);
  await page.goto('/patient/records');
  await expect(page.getByText('Your newest prescription is saved on this device')).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText('No prescriptions yet')).toHaveCount(0);
  await page.getByRole('link', { name: /Open it/ }).click();
  await expect(page.getByText('This is the copy saved on this device')).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.locator('app-rx-sheet')).toBeVisible();
  await context.setOffline(false);
});
