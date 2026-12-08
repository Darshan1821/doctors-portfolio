import { expect, signIn, test } from './support/fixtures';
import { get, istDay, put } from './support/emulator';
import { World, seed } from './support/seed';

let world: World;
test.beforeEach(async () => {
  world = await seed();
});

/** An online consultation today at 23:00 (always inside the calendar's week view). */
async function onlineVisit(status: string, extra: Record<string, unknown> = {}) {
  const date = istDay();
  const start = new Date(`${date}T23:00:00+05:30`);
  await put('appointments/v1', {
    doctorId: 'd1',
    doctorUid: world.doctorUid,
    doctorName: 'Dr. Shreya Patel',
    patientId: world.patientUid,
    patientAccountUid: world.patientUid,
    patientName: 'Priya Shah',
    patientPhone: '9876543210',
    location: 'online',
    locationName: 'Online consultation',
    date,
    start: '23:00',
    end: '23:20',
    startAt: start,
    endAt: new Date(start.getTime() + 20 * 60e3),
    type: 'follow-up',
    status,
    lockId: `d1_online_${date.replace(/-/g, '')}_2300`,
    payment: { mode: 'free', amount: 0, ref: 'AYR-ONLINE' },
    rescheduleCount: 0,
    meetingLink: null,
    source: 'online',
    ...extra,
  });
}

test('confirming an online visit gives it a video link the doctor can change', async ({
  page,
  errors,
}) => {
  await onlineVisit('REQUESTED');
  await signIn(page, 'doctor', 'doctor@example.com');
  await page.goto('/doctor/requests');
  await page
    .getByRole('button', { name: /Priya Shah/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect
    .poll(async () => (await get('appointments/v1'))?.['meetingLink'])
    .toMatch(/^https:\/\/meet\.jit\.si\/AyurvedaConsult-/);

  await page.goto('/doctor/calendar');
  await page
    .getByRole('button', { name: /11:00 pm.*Priya Shah/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Change video link' }).click();
  await page.getByLabel('Your meeting link').fill('https://zoom.us/j/123456');
  await page.getByRole('button', { name: 'Save link' }).click();
  await expect
    .poll(async () => (await get('appointments/v1'))?.['meetingLink'])
    .toBe('https://zoom.us/j/123456');
  expect(errors).toEqual([]);
});

test('the patient sees a Join button for a confirmed online visit', async ({ page, errors }) => {
  await onlineVisit('CONFIRMED', { meetingLink: 'https://meet.jit.si/AyurvedaConsult-e2etest' });
  await signIn(page, 'patient', 'priya@example.com');
  await page.goto('/patient/appointments/v1');
  await expect(page.getByRole('link', { name: 'Join video consultation' })).toHaveAttribute(
    'href',
    'https://meet.jit.si/AyurvedaConsult-e2etest',
  );
  expect(errors).toEqual([]);
});

test('after feedback the patient is offered the clinic Google review link', async ({
  page,
  errors,
}) => {
  const review = 'https://g.page/r/e2e-clinic/review';
  const clinic = await get('clinics/c1');
  await put('clinics/c1', { ...clinic, reviewUrl: review });
  const a1 = await get('appointments/a1');
  await put('appointments/a1', { ...a1, status: 'COMPLETED' });
  await put('feedback/a1', {
    appointmentId: 'a1',
    doctorId: 'd1',
    doctorUid: world.doctorUid,
    doctorName: 'Dr. Shreya Patel',
    patientId: world.patientUid,
    patientAccountUid: world.patientUid,
    patientName: 'Priya Shah',
    location: 'c1',
    locationName: 'Vakhariya Ayurveda',
    date: world.today,
    // A low rating still gets the link: Google does not allow asking only happy patients.
    rating: 2,
    text: '',
    publishConsent: false,
    doctorReply: null,
    repliedAt: null,
    testimonialStatus: 'none',
  });
  await signIn(page, 'patient', 'priya@example.com');
  await page.goto('/patient/appointments/a1');
  await expect(page.getByRole('link', { name: 'Review on Google' })).toHaveAttribute(
    'href',
    review,
  );
  expect(errors).toEqual([]);
});

test('the site policy allows the Cloudflare Web Analytics beacon', async ({ page }) => {
  await page.goto('/');
  const violations = await page.evaluate(async () => {
    const seen: string[] = [];
    document.addEventListener('securitypolicyviolation', (e) =>
      seen.push(`${e.violatedDirective} ${e.blockedURI}`),
    );
    const s = document.createElement('script');
    s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    s.setAttribute('data-cf-beacon', JSON.stringify({ token: 'e2e-test', spa: false }));
    document.body.appendChild(s);
    await new Promise((r) => setTimeout(r, 2000));
    return seen;
  });
  expect(violations).toEqual([]);
});
