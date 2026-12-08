import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { setKeySetForTests } from '../src/auth';
import { bookingHousekeeping } from '../src/booking/housekeeping';
import { encodeFields } from '../src/firestore/values';
import worker from '../src/index';
import { istInstant } from '../../../src/app/data/booking/slots';
import { FakeFirestore } from './fake-firestore';
import { makeCtx, makeEnv, stubFetch } from './fakes';

let key: CryptoKey;
beforeAll(async () => {
  const pair = await generateKeyPair('RS256');
  key = pair.privateKey;
  setKeySetForTests(
    createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'k', alg: 'RS256' }] }),
  );
});
afterAll(() => setKeySetForTests(null));

// Monday 7 Dec 2026, 08:00 in India. Bookings are for Tuesday 8 Dec.
const NOW = istInstant('2026-12-07', '08:00');
const DAY = '2026-12-08';
const MIN = 60_000;

let fs: FakeFirestore;
let calls: ReturnType<typeof stubFetch>;
const env = makeEnv();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  fs = new FakeFirestore();
  calls = stubFetch([['firestore.test', fs.handle]]);
  const seed = (path: string, data: Record<string, unknown>) => fs.seed(path, encodeFields(data));
  seed('doctors/d1', {
    uid: 'doc1',
    firstName: 'Shreya',
    lastName: 'Patel',
    status: true,
    clinicIds: ['c1'],
    fees: { c1: 500, online: 300 },
  });
  seed('clinics/c1', { name: 'Vakhariya Ayurveda', status: true });
  const week = { from: '10:00', to: '12:00' };
  seed('doctors/d1/schedules/c1', {
    kind: 'clinic',
    days: { '0': [], '1': [week], '2': [week], '3': [week], '4': [week], '5': [week], '6': [] },
    slotMinutes: 15,
    bufferMinutes: 0,
    active: true,
  });
  seed('doctors/d1/schedules/online', {
    kind: 'online',
    days: { '2': [{ from: '18:00', to: '19:00' }] },
    slotMinutes: 20,
    bufferMinutes: 0,
    active: true,
  });
  seed('doctors/d1/private/settings', {
    upiId: 'clinic@okhdfc',
    payeeName: 'Dr Shreya',
    paymentWindowMinutes: 30,
    bookingHorizonDays: 30,
    minLeadHours: 2,
    cancelCutoffHours: 4,
    payAtClinic: { c1: true },
    onlinePrepay: true,
  });
  for (const p of ['p1', 'p2']) {
    seed(`patients/${p}`, {
      name: `Patient ${p}`,
      phone: '9876543210',
      accountUid: p,
      ownerUid: p,
    });
  }
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const token = (uid: string, claims: Record<string, unknown> = {}) =>
  new SignJWT({ email: `${uid}@example.com`, ...claims })
    .setProtectedHeader({ alg: 'RS256', kid: 'k' })
    .setSubject(uid)
    .setAudience('demo-project')
    .setIssuer('https://securetoken.google.com/demo-project')
    .setIssuedAt(Math.floor(Date.now() / 1000))
    .setExpirationTime(Math.floor(Date.now() / 1000) + 3600)
    .sign(key);

async function post(uid: string, path: string, body: unknown = {}, claims = {}) {
  const req = new Request(`https://api.test${path}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${await token(uid, claims)}`,
      'content-type': 'application/json',
      origin: 'https://example.web.app',
    },
    body: JSON.stringify(body),
  });
  const { ctx, settle } = makeCtx();
  const res = await worker.fetch(req as Parameters<typeof worker.fetch>[0], env, ctx);
  await settle();
  return { status: res.status, body: (await res.json()) as Record<string, any> };
}
const asDoctor = (path: string, body: unknown = {}) => post('doc1', path, body, { doctor: true });
const book = (uid = 'p1', start = '10:00', extra: Record<string, unknown> = {}) =>
  post(uid, '/booking/hold', { doctorId: 'd1', location: 'c1', date: DAY, start, ...extra });
const appt = (id: string) => fs.data(`appointments/${id}`) as Record<string, any>;
const lock = (start: string, date = DAY, loc = 'c1') =>
  fs.data(`slotLocks/d1_${loc}_${date.replace(/-/g, '')}_${start.replace(':', '')}`) as
    Record<string, any> | undefined;
const events = (id: string) => fs.paths(`appointments/${id}/events/`).length;
const advance = (ms: number) => vi.setSystemTime(new Date(Date.now() + ms));

describe('hold', () => {
  it('books for a family member the caller added, with intake', async () => {
    fs.seed(
      'patients/kid1',
      encodeFields({ name: 'Aarav p1', ownerUid: 'p1', accountUid: null, phone: '' }),
    );
    const res = await book('p1', '10:00', {
      patientId: 'kid1',
      note: 'Cough',
      duration: '2 weeks',
      priorTreatment: 'Honey and tulsi',
    });
    expect(res.status).toBe(201);
    expect(appt(res.body['id'])).toMatchObject({
      patientId: 'kid1',
      patientAccountUid: 'p1',
      patientName: 'Aarav p1',
      patientPhone: '9876543210',
      intake: { duration: '2 weeks', priorTreatment: 'Honey and tulsi' },
    });
    // Someone else's family member, or another account's own record: refused.
    expect((await book('p2', '10:15', { patientId: 'kid1' })).status).toBe(403);
    expect((await book('p2', '10:15', { patientId: 'p1' })).status).toBe(403);
  });

  it('holds a UPI booking for the payment window and locks the slot', async () => {
    const res = await book();
    expect(res.status).toBe(201);
    expect(res.body['status']).toBe('HELD');
    expect(res.body['payment']).toMatchObject({ mode: 'upi', amount: 500 });
    expect(res.body['payment'].ref).toMatch(/^AYR-[A-Z2-9]{6}$/);
    const a = appt(res.body['id']);
    expect(a).toMatchObject({
      doctorUid: 'doc1',
      patientAccountUid: 'p1',
      locationName: 'Vakhariya Ayurveda',
      start: '10:00',
      end: '10:15',
      status: 'HELD',
    });
    expect(a['holdExpiresAt'].getTime()).toBe(NOW.getTime() + 30 * MIN);
    expect(lock('10:00')).toMatchObject({ status: 'HELD', appointmentId: res.body['id'] });
    expect(events(res.body['id'])).toBe(1);
  });

  it('goes straight to the doctor when the patient pays at the clinic', async () => {
    const res = await book('p1', '10:15', { payAt: 'clinic' });
    expect(res.body['status']).toBe('REQUESTED');
    expect(lock('10:15')).toMatchObject({ status: 'BOOKED', holdExpiresAt: null });
  });

  it('refuses times outside the hours, inside the lead time, and unknown locations', async () => {
    expect((await book('p1', '12:00')).body['error'].code).toBe('slot_taken');
    expect((await book('p1', '10:05')).status).toBe(409);
    expect(
      (
        await post('p1', '/booking/hold', {
          doctorId: 'd1',
          location: 'online',
          date: '2026-12-07',
          start: '09:00',
        })
      ).status,
    ).toBe(409);
    expect((await book('p1', '10:00', { location: 'c9' })).status).toBe(400);
  });

  it('needs a completed profile and stops a doctor booking themself', async () => {
    expect((await book('stranger')).body['error'].code).toBe('profile_required');
    fs.seed(
      'patients/doc1',
      encodeFields({ name: 'Doc', phone: '9876543210', accountUid: 'doc1' }),
    );
    expect((await book('doc1')).status).toBe(400);
  });

  it('limits live unpaid holds per patient', async () => {
    expect((await book('p1', '10:00')).status).toBe(201);
    expect((await book('p1', '10:15')).status).toBe(201);
    expect((await book('p1', '10:30')).body['error'].code).toBe('too_many_holds');
  });

  it('never double-books: 20 patients racing for one slot, exactly one wins', async () => {
    for (let i = 0; i < 20; i++)
      fs.seed(
        `patients/r${i}`,
        encodeFields({ name: `R${i}`, phone: '9876543210', accountUid: `r${i}` }),
      );
    const results = await Promise.all(Array.from({ length: 20 }, (_, i) => book(`r${i}`, '11:00')));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(19);
    expect(fs.paths('appointments/').filter((p) => p.split('/').length === 2)).toHaveLength(1);
  });

  it('lets someone else take a hold whose time ran out; the old booking expires', async () => {
    const first = await book('p1');
    expect((await book('p2')).status).toBe(409);
    advance(31 * MIN);
    const second = await book('p2');
    expect(second.status).toBe(201);
    expect(appt(first.body['id'])['status']).toBe('EXPIRED');
    expect(lock('10:00')?.['appointmentId']).toBe(second.body['id']);
    // The first patient's late payment is refused, not silently accepted.
    const late = await post('p1', `/booking/${first.body['id']}/payment`, { utr: '123456789012' });
    expect(late.status).toBe(409);
  });
});

describe('payment and confirmation', () => {
  it('UTR → awaiting confirmation → doctor confirms; care link created', async () => {
    const { body } = await book();
    const id = body['id'];
    expect((await post('p1', `/booking/${id}/payment`, { utr: '12345' })).status).toBe(400);
    const paid = await post('p1', `/booking/${id}/payment`, { utr: '1234 5678 9012' });
    expect(paid.body['status']).toBe('PAYMENT_SUBMITTED');
    expect(appt(id)['payment'].utr).toBe('123456789012');
    expect(lock('10:00')).toMatchObject({ status: 'BOOKED', holdExpiresAt: null });

    expect((await post('p1', `/booking/${id}/confirm`)).status).toBe(403);
    expect((await asDoctor(`/booking/${id}/confirm`)).body['status']).toBe('CONFIRMED');
    expect(appt(id)['payment'].verifiedAt).toBeInstanceOf(Date);
    expect(fs.data('careLinks/doc1_p1')).toMatchObject({ doctorUid: 'doc1', patientId: 'p1' });
    expect(events(id)).toBe(3);
    // Confirming twice is a clear conflict, not a second transition.
    expect((await asDoctor(`/booking/${id}/confirm`)).body['error'].code).toBe('wrong_status');
  });

  it('flags a UTR used on another booking unless the doctor overrides', async () => {
    const a = (await book('p1', '10:00')).body['id'];
    const b = (await book('p2', '10:15')).body['id'];
    await post('p1', `/booking/${a}/payment`, { utr: '111122223333' });
    await post('p2', `/booking/${b}/payment`, { utr: '111122223333' });
    expect((await asDoctor(`/booking/${b}/confirm`)).body['error'].code).toBe('utr_reused');
    expect((await asDoctor(`/booking/${b}/confirm`, { force: true })).status).toBe(200);
  });

  it('rejection frees the slot and records a refund for paid bookings', async () => {
    const id = (await book()).body['id'];
    await post('p1', `/booking/${id}/payment`, { utr: '123456789012' });
    expect((await asDoctor(`/booking/${id}/reject`, {})).status).toBe(400);
    const res = await asDoctor(`/booking/${id}/reject`, { reason: 'Clinic closed that morning' });
    expect(res.body['status']).toBe('REJECTED');
    expect(appt(id)['refund']).toMatchObject({ status: 'pending', amount: 500 });
    expect(lock('10:00')).toBeUndefined();
    expect((await asDoctor(`/booking/${id}/refund`, { ref: 'UPI-9988' })).status).toBe(200);
    expect(appt(id)['refund']).toMatchObject({ status: 'refunded', ref: 'UPI-9988' });
  });

  it('keeps other people out: patients and doctors see only their own bookings', async () => {
    const id = (await book()).body['id'];
    expect((await post('p2', `/booking/${id}/payment`, { utr: '123456789012' })).status).toBe(404);
    expect((await post('doc2', `/booking/${id}/confirm`, {}, { doctor: true })).status).toBe(404);
  });
});

async function confirmed(uid = 'p1', start = '10:00') {
  const id = (await book(uid, start, { payAt: 'clinic' })).body['id'];
  await asDoctor(`/booking/${id}/confirm`);
  return id as string;
}

describe('cancel', () => {
  it('patient may cancel before the cut-off, not after', async () => {
    const id = await confirmed();
    advance(20 * 60 * MIN); // 04:00 Tue: 6 h before
    expect((await post('p1', `/booking/${id}/cancel`)).body['status']).toBe('CANCELLED');
    expect(lock('10:00')).toBeUndefined();

    const late = await confirmed('p2', '11:00');
    advance(4 * 60 * MIN); // 08:00 Tue: 3 h before 11:00
    expect((await post('p2', `/booking/${late}/cancel`)).body['error'].code).toBe('past_cutoff');
    expect((await asDoctor(`/booking/${late}/cancel`, { reason: 'Doctor unwell' })).status).toBe(
      200,
    );
    expect(appt(late)).toMatchObject({ status: 'CANCELLED', cancelledBy: 'doctor' });
  });
});

describe('reschedule', () => {
  it('patient request holds the new time; approval moves it, once only', async () => {
    const id = await confirmed();
    const res = await post('p1', `/booking/${id}/reschedule-request`, {
      date: DAY,
      start: '11:30',
    });
    expect(res.body['status']).toBe('RESCHEDULE_REQUESTED');
    expect(lock('10:00')?.['status']).toBe('BOOKED');
    expect(lock('11:30')).toMatchObject({ status: 'HELD', purpose: 'reschedule' });
    // Nobody else can take the requested time meanwhile.
    expect((await book('p2', '11:30')).status).toBe(409);

    expect((await asDoctor(`/booking/${id}/reschedule-decision`, { approve: true })).status).toBe(
      200,
    );
    expect(appt(id)).toMatchObject({
      status: 'CONFIRMED',
      start: '11:30',
      rescheduleCount: 1,
      reschedule: null,
    });
    expect(lock('10:00')).toBeUndefined();
    expect(lock('11:30')).toMatchObject({ status: 'BOOKED', purpose: 'booking' });

    const again = await post('p1', `/booking/${id}/reschedule-request`, {
      date: DAY,
      start: '11:45',
    });
    expect(again.body['error'].code).toBe('limit');
  });

  it('declined request keeps the original and frees the requested time', async () => {
    const id = await confirmed();
    await post('p1', `/booking/${id}/reschedule-request`, { date: DAY, start: '11:30' });
    await asDoctor(`/booking/${id}/reschedule-decision`, {
      approve: false,
      reason: 'Fully booked',
    });
    expect(appt(id)).toMatchObject({ status: 'CONFIRMED', start: '10:00', rescheduleCount: 0 });
    expect(lock('11:30')).toBeUndefined();
    expect(lock('10:00')?.['status']).toBe('BOOKED');
  });

  it('doctor can move a booking anywhere free, without limits', async () => {
    const id = await confirmed();
    await confirmed('p2', '10:30');
    expect(
      (await asDoctor(`/booking/${id}/reschedule`, { date: DAY, start: '10:30' })).status,
    ).toBe(409);
    const moved = await asDoctor(`/booking/${id}/reschedule`, {
      date: '2026-12-09',
      start: '16:00',
    });
    expect(moved.body).toMatchObject({ date: '2026-12-09', start: '16:00', end: '16:15' });
    expect(lock('10:00')).toBeUndefined();
    expect(lock('16:00', '2026-12-09')?.['appointmentId']).toBe(id);
  });
});

describe('walk-in', () => {
  it('creates the patient, care link and a confirmed booking', async () => {
    const res = await asDoctor('/booking/walk-in', {
      doctorId: 'd1',
      location: 'c1',
      date: DAY,
      start: '15:00',
      minutes: 30,
      name: 'Ramesh Shah',
      phone: '9898989898',
    });
    expect(res.status).toBe(201);
    const a = appt(res.body['id']);
    expect(a).toMatchObject({
      status: 'CONFIRMED',
      end: '15:30',
      source: 'walk-in',
      patientAccountUid: null,
    });
    expect(a['payment']).toMatchObject({ mode: 'clinic', amount: 500 });
    expect(fs.data(`patients/${res.body['patientId']}`)).toMatchObject({
      name: 'Ramesh Shah',
      accountUid: null,
    });
    expect(fs.data(`careLinks/doc1_${res.body['patientId']}`)).toBeDefined();
  });

  it('only for patients the doctor already treats, and only on their own profile', async () => {
    const base = { doctorId: 'd1', location: 'c1', date: DAY, start: '15:00' };
    expect((await asDoctor('/booking/walk-in', { ...base, patientId: 'p1' })).status).toBe(403);
    expect(
      (
        await post(
          'doc2',
          '/booking/walk-in',
          { ...base, name: 'X Y', phone: '9898989898' },
          { doctor: true },
        )
      ).status,
    ).toBe(403);
  });
});

describe("today's queue", () => {
  const walkIn = async (start: string, name: string) =>
    (
      await asDoctor('/booking/walk-in', {
        doctorId: 'd1',
        location: 'c1',
        date: DAY,
        start,
        name,
        phone: '9898989898',
        email: `${name.split(' ')[0].toLowerCase()}@example.com`,
      })
    ).body['id'] as string;

  it('checks in, calls in, and tells only those still waiting that the doctor is late', async () => {
    const a = await walkIn('10:00', 'Ramesh Shah');
    const b = await walkIn('10:30', 'Sita Rao');
    // Not on the day yet.
    expect((await asDoctor(`/booking/${a}/call`)).status).toBe(409);

    vi.setSystemTime(istInstant(DAY, '09:45'));
    expect((await asDoctor(`/booking/${a}/status`, { status: 'CHECKED_IN' })).status).toBe(200);
    expect(appt(a)['checkedInAt']).toBeTruthy();

    let late = await asDoctor('/booking/running-late', { location: 'c1', minutes: 20 });
    expect(late.body['notified']).toBe(2);
    expect(appt(b)['runningLate']).toMatchObject({ minutes: 20 });

    expect((await asDoctor(`/booking/${a}/call`)).status).toBe(200);
    expect(appt(a)).toMatchObject({ status: 'CHECKED_IN' });
    expect(appt(a)['calledAt']).toBeTruthy();

    late = await asDoctor('/booking/running-late', { location: 'c1', minutes: 30 });
    expect(late.body['notified']).toBe(1);
    expect(appt(b)['runningLate']).toMatchObject({ minutes: 30 });
    expect(appt(a)['runningLate']['minutes']).toBe(20);
  });

  it('refuses odd minutes, other places and other doctors', async () => {
    const a = await walkIn('10:00', 'Ramesh Shah');
    vi.setSystemTime(istInstant(DAY, '09:45'));
    expect((await asDoctor('/booking/running-late', { location: 'c1', minutes: 7 })).status).toBe(
      400,
    );
    expect(
      (await asDoctor('/booking/running-late', { location: 'online', minutes: 10 })).body[
        'notified'
      ],
    ).toBe(0);
    expect((await post('doc2', `/booking/${a}/call`, {}, { doctor: true })).status).toBe(404);
    expect(
      (await post('p1', '/booking/running-late', { location: 'c1', minutes: 10 })).status,
    ).toBe(403);
  });
});

describe('housekeeping', () => {
  it('expires stale holds and unconfirmed bookings, lapses reschedule requests, sends reminders', async () => {
    const held = (await book('p1', '10:00')).body['id'];
    const unpaid = (await book('p2', '10:15')).body['id'];
    await post('p2', `/booking/${unpaid}/payment`, { utr: '123456789012' });
    const moving = await confirmed('p1', '11:00');
    await post('p1', `/booking/${moving}/reschedule-request`, { date: DAY, start: '11:45' });

    advance(31 * MIN);
    let counts = await bookingHousekeeping(env);
    expect(counts.holds).toBe(1);
    expect(appt(held)['status']).toBe('EXPIRED');
    expect(lock('10:00')).toBeUndefined();

    // Tuesday 07:30 (an hourly reminder run): 3.5 h before 11:00, past the 4 h cut-off,
    // so the reschedule request lapses.
    vi.setSystemTime(istInstant(DAY, '07:30'));
    counts = await bookingHousekeeping(env);
    expect(counts.reschedules).toBe(1);
    expect(appt(moving)).toMatchObject({ status: 'CONFIRMED', start: '11:00', reschedule: null });
    expect(lock('11:45')).toBeUndefined();
    expect(counts.reminders).toBe(1);
    expect(appt(moving)['reminders']).toMatchObject({ day: true });

    // After 10:15 the never-confirmed paid booking expires with a refund due.
    vi.setSystemTime(istInstant(DAY, '10:20'));
    counts = await bookingHousekeeping(env);
    expect(counts.unconfirmed).toBe(1);
    expect(appt(unpaid)).toMatchObject({
      status: 'EXPIRED',
      refund: { status: 'pending', amount: 500 },
    });
    const doctorNotes = fs.paths('notifications/doc1/items/').map((p) => fs.data(p)?.['type']);
    expect(doctorNotes).toContain('booking.expired');
    expect(calls.length).toBeGreaterThan(0);
  });
});

describe('reads', () => {
  const get = async (path: string, uid?: string) => {
    const headers: Record<string, string> = { origin: 'https://example.web.app' };
    if (uid) headers['authorization'] = `Bearer ${await token(uid)}`;
    const { ctx } = makeCtx();
    const res = await worker.fetch(
      new Request(`https://api.test${path}`, { headers }) as Parameters<typeof worker.fetch>[0],
      env,
      ctx,
    );
    return { status: res.status, body: (await res.json()) as Record<string, any> };
  };

  it('lists a day of slots with the terms, publicly, without private settings', async () => {
    await book('p1', '10:00');
    const res = await get(`/booking/slots?doctorId=d1&location=c1&date=${DAY}`);
    expect(res.status).toBe(200);
    expect(res.body['slots']).toHaveLength(8);
    expect(res.body['slots'][0]).toEqual({ start: '10:00', end: '10:15', available: false });
    expect(res.body['terms']).toMatchObject({
      fee: 500,
      upi: true,
      payAtClinic: true,
      cancelCutoffHours: 4,
    });
    expect(JSON.stringify(res.body)).not.toContain('okhdfc');
  });

  it('shows UPI details only to the booking patient', async () => {
    const id = (await book('p1')).body['id'];
    const mine = await get(`/booking/${id}/checkout`, 'p1');
    expect(mine.body).toMatchObject({ upiId: 'clinic@okhdfc', amount: 500 });
    expect((await get(`/booking/${id}/checkout`, 'p2')).status).toBe(404);
  });
});

describe('video link for online consultations (DOC-18)', () => {
  async function onlineConfirmed() {
    const id = (await book('p1', '18:00', { location: 'online' })).body['id'] as string;
    await post('p1', `/booking/${id}/payment`, { utr: '555566667777' });
    expect((await asDoctor(`/booking/${id}/confirm`)).status).toBe(200);
    return id;
  }
  afterEach(() => {
    env.MEETING_PROVIDER = undefined;
  });

  it('gives a confirmed online visit a Jitsi room; clinic visits get none', async () => {
    const id = await onlineConfirmed();
    expect(appt(id)['meetingLink']).toMatch(
      /^https:\/\/meet\.jit\.si\/AyurvedaConsult-[a-z2-9]{16}$/,
    );
    expect(appt(id)['meetingEventId']).toBeNull();
    const clinic = await confirmed('p2', '10:00');
    expect(appt(clinic)['meetingLink']).toBeNull();
  });

  it('uses Google Meet when enabled and removes the event on cancellation', async () => {
    env.MEETING_PROVIDER = 'meet';
    calls = stubFetch([
      ['firestore.test', fs.handle],
      ['oauth2.googleapis.com', () => Response.json({ access_token: 't', expires_in: 3600 })],
      [
        'calendar/v3',
        (call) =>
          call.method === 'POST'
            ? Response.json({ id: 'ev1', hangoutLink: 'https://meet.google.com/abc-defg-hij' })
            : new Response(null, { status: 204 }),
      ],
    ]);
    const id = await onlineConfirmed();
    expect(appt(id)).toMatchObject({
      meetingLink: 'https://meet.google.com/abc-defg-hij',
      meetingEventId: 'ev1',
    });
    const created = calls.find((c) => c.url.includes('calendar/v3') && c.method === 'POST')!;
    expect(created.url).toContain('conferenceDataVersion=1');
    expect(JSON.stringify(created.body)).not.toContain('Patient p1');

    await asDoctor(`/booking/${id}/cancel`, { reason: 'Doctor unwell' });
    expect(calls.some((c) => c.method === 'DELETE' && c.url.includes('/events/ev1'))).toBe(true);
  });

  it('falls back to Jitsi when Meet cannot be created', async () => {
    env.MEETING_PROVIDER = 'meet';
    stubFetch([
      ['firestore.test', fs.handle],
      ['oauth2.googleapis.com', () => Response.json({ error: 'invalid_scope' }, { status: 400 })],
    ]);
    const id = await onlineConfirmed();
    expect(appt(id)['meetingLink']).toMatch(/^https:\/\/meet\.jit\.si\//);
  });

  it('lets the doctor paste their own link or get a new one', async () => {
    const id = await onlineConfirmed();
    const first = appt(id)['meetingLink'];
    expect((await asDoctor(`/booking/${id}/meeting`, { link: 'javascript:alert(1)' })).status).toBe(
      400,
    );
    expect((await asDoctor(`/booking/${id}/meeting`, { link: 'http://zoom.us/j/1' })).status).toBe(
      400,
    );
    const own = await asDoctor(`/booking/${id}/meeting`, { link: ' https://zoom.us/j/123 ' });
    expect(own.body['meetingLink']).toBe('https://zoom.us/j/123');
    expect(appt(id)['meetingLink']).toBe('https://zoom.us/j/123');
    const fresh = await asDoctor(`/booking/${id}/meeting`, {});
    expect(fresh.body['meetingLink']).toMatch(/^https:\/\/meet\.jit\.si\//);
    expect(fresh.body['meetingLink']).not.toBe(first);
    expect((await post('p1', `/booking/${id}/meeting`, {})).status).toBe(403);
    const clinic = await confirmed('p2', '10:00');
    expect((await asDoctor(`/booking/${clinic}/meeting`, {})).status).toBe(400);
  });
});
