import {
  CONSULT_TYPES,
  LATE_MINUTES,
  UTR_RE,
  type AppointmentStatus,
  type ConsultType,
  type PaymentMode,
} from '../../../../src/app/data/booking/types';
import {
  computeSlots,
  findBookable,
  fromMinutes,
  isDate,
  isTime,
  istInstant,
  lockId,
  toMinutes,
} from '../../../../src/app/data/booking/slots';
import { requireCaller, type Caller } from '../auth';
import {
  beforeCutoff,
  commitOrConflict,
  conflict,
  doctorName,
  eventWrite,
  loadAppointment,
  loadDoctor,
  loadSettings,
  newId,
  paymentRef,
  releaseLock,
  requireStatus,
  slotContext,
  takeLock,
  tellDoctor,
  tellPatient,
  todayIst,
  when,
  type LockDoc,
  type StoredAppointment,
} from '../booking/engine';
import { viewerUid } from '../../../../src/app/data/clinical/types';
import { Firestore, type FsDoc, type FsWrite } from '../firestore/client';
import { notify } from '../notify';
import { cleanMeetingLink, createMeeting, dropMeeting } from '../booking/meeting';
import { SERVER_TIME } from '../firestore/values';
import { badRequest, forbidden, json, readJson } from '../http';
import type { Handler, RouteContext } from '../router';
import { Validator } from '../validate';

/** Live unpaid holds one patient may keep at once (stops slot squatting). */
const MAX_LIVE_HOLDS = 2;

interface PatientDoc {
  name?: string;
  phone?: string;
  email?: string | null;
  accountUid?: string | null;
  ownerUid?: string | null;
}

interface ClinicDoc {
  name?: string;
}

const now = () => new Date();

function slotBody(body: Record<string, unknown>): { date: string; start: string } {
  const { date, start } = body;
  const errors: Record<string, string> = {};
  if (!isDate(date)) errors['date'] = 'Choose a date.';
  if (!isTime(start)) errors['start'] = 'Choose a time.';
  if (Object.keys(errors).length) throw badRequest('Choose a date and time.', errors);
  return { date: date as string, start: start as string };
}

async function locationName(db: Firestore, location: string): Promise<string> {
  if (location === 'online') return 'Online consultation';
  return (await db.get<ClinicDoc>(`clinics/${location}`))?.data.name ?? 'Clinic';
}

const paid = (a: StoredAppointment) => a.payment.mode === 'upi' && !!a.payment.utr;

// ---------------------------------------------------------------- patient

/**
 * `POST /booking/hold` (PAT-11, PAT-12, PAT-14): takes a slot for the signed-in
 * patient. UPI bookings are `HELD` for the doctor's payment window; pay-at-clinic
 * and free bookings go straight to `REQUESTED`.
 */
export const hold: Handler = async (c) => {
  const caller = await requireCaller(c.request, c.env);
  const body = await readJson(c.request);
  const v = new Validator(body);
  const doctorId = v.id('doctorId', 'Doctor')!;
  const location = v.id('location', 'Location')!;
  const note = v.text('note', 'Reason for visit', 0, 300, { optional: true }) ?? null;
  const forId = v.id('patientId', 'Patient', { optional: true });
  const duration = v.text('duration', 'How long', 0, 100, { optional: true }) || null;
  const prior = v.text('priorTreatment', 'Treatment so far', 0, 500, { optional: true }) || null;
  v.check();
  const { date, start } = slotBody(body);
  const type = (body['type'] ?? 'new') as ConsultType;
  if (!(type in CONSULT_TYPES)) throw badRequest('Choose the kind of consultation.');
  const wantsClinicPay = body['payAt'] === 'clinic';

  const db = new Firestore(c.env);
  const t = now();
  const self = await db.get<PatientDoc>(`patients/${caller.uid}`);
  if (!self?.data.name || !self.data.phone)
    throw conflict('Complete your profile before booking.', 'profile_required');
  // PAT-2: booking for a family member the caller added (their record, the caller's account).
  let patientId = caller.uid;
  let patient = self;
  if (forId && forId !== caller.uid) {
    const member = await db.get<PatientDoc>(`patients/${forId}`);
    if (!member || member.data.ownerUid !== caller.uid || member.data.accountUid)
      throw forbidden('You can book only for yourself or family members you added.');
    patientId = forId;
    patient = member;
  }

  const doctor = await loadDoctor(db, doctorId);
  if (doctor.data.uid === caller.uid)
    throw badRequest('You cannot book an appointment with yourself.');
  const offered =
    location === 'online'
      ? doctor.data.fees?.['online'] !== undefined
      : (doctor.data.clinicIds ?? []).includes(location);
  if (!offered) throw badRequest('This doctor does not consult there.');

  const settings = await loadSettings(db, doctorId);
  const [{ query, locks }, live, place] = await Promise.all([
    slotContext(db, doctorId, location, date, settings, t),
    db.query<StoredAppointment>('appointments', {
      where: [
        ['patientAccountUid', 'EQUAL', caller.uid],
        ['status', 'EQUAL', 'HELD'],
      ],
      limit: 10,
    }),
    locationName(db, location),
  ]);
  const slot = findBookable(query, start);
  if (!slot) throw conflict('That time is no longer available. Please pick another.', 'slot_taken');
  if (live.filter((a) => new Date(a.data.holdExpiresAt ?? 0) > t).length >= MAX_LIVE_HOLDS)
    throw conflict('Finish paying for your other bookings first.', 'too_many_holds');

  const fee = Math.max(0, Number(doctor.data.fees?.[location] ?? 0));
  const clinicPayAllowed =
    location === 'online' ? !settings.onlinePrepay : !!settings.payAtClinic[location];
  let mode: PaymentMode;
  if (fee === 0) mode = 'free';
  else if (wantsClinicPay && clinicPayAllowed) mode = 'clinic';
  else if (settings.upiId) mode = 'upi';
  else if (clinicPayAllowed) mode = 'clinic';
  else throw conflict('This doctor is not accepting payments yet. Please try later.', 'no_payment');

  const id = newId();
  const status: AppointmentStatus = mode === 'upi' ? 'HELD' : 'REQUESTED';
  const holdExpiresAt =
    mode === 'upi' ? new Date(t.getTime() + settings.paymentWindowMinutes * 60_000) : null;
  const lock: LockDoc = {
    doctorId,
    location,
    date,
    start,
    end: slot.end,
    status: mode === 'upi' ? 'HELD' : 'BOOKED',
    holdExpiresAt,
    appointmentId: id,
    purpose: 'booking',
  };
  const existing = locks.find((l) => l.data.start === start);
  const appointment: StoredAppointment = {
    doctorId,
    doctorUid: doctor.data.uid!,
    doctorName: doctorName(doctor.data),
    patientId,
    patientAccountUid: caller.uid,
    patientName: patient.data.name ?? self.data.name,
    patientPhone: patient.data.phone || self.data.phone,
    patientEmail: caller.email,
    location,
    locationName: place,
    date,
    start,
    end: slot.end,
    startAt: slot.startAt,
    endAt: istInstant(date, slot.end),
    type,
    note,
    intake: duration || prior ? { duration, priorTreatment: prior } : null,
    status,
    lockId: lockId(doctorId, location, date, start),
    holdExpiresAt,
    payment: {
      mode,
      amount: fee,
      ref: paymentRef(),
      utr: null,
      submittedAt: null,
      verifiedAt: null,
    },
    refund: null,
    rescheduleCount: 0,
    reschedule: null,
    reason: null,
    cancelledBy: null,
    meetingLink: null,
    source: 'online',
  };
  await commitOrConflict(db, [
    ...takeLock(existing, lock, t),
    {
      op: 'create',
      path: `appointments/${id}`,
      data: { ...appointment, createdAt: SERVER_TIME, updatedAt: SERVER_TIME },
    },
    eventWrite(id, 'patient', null, status),
  ]);

  if (status === 'REQUESTED')
    tellDoctor(c.env, c.ctx, appointment, id, {
      type: 'booking.requested',
      title: `New request: ${appointment.patientName}`,
      body: `${when(appointment)} · ${place}${mode === 'clinic' ? ' · pays at the clinic' : ''}`,
    });
  return json({ id, status, holdExpiresAt, payment: appointment.payment }, 201);
};

/** `POST /booking/:id/payment` (PAT-13): the patient's UTR (and optional screenshot). */
export const submitPayment: Handler = async (c) => {
  const caller = await requireCaller(c.request, c.env);
  const db = new Firestore(c.env);
  const { doc } = await loadAppointment(db, c.params['id'], caller, 'patient');
  const a = doc.data;
  requireStatus(doc, ['HELD', 'PAYMENT_SUBMITTED']);
  if (a.payment.mode !== 'upi') throw conflict('This booking is not paid by UPI.');

  const body = await readJson(c.request);
  const utr = String(body['utr'] ?? '').replace(/\s/g, '');
  if (!UTR_RE.test(utr))
    throw badRequest('Enter the 12-digit UTR from your UPI app.', { utr: 'Enter 12 digits.' });
  const screenshotFileId = body['screenshotFileId'];
  if (screenshotFileId !== undefined && screenshotFileId !== null) {
    if (typeof screenshotFileId !== 'string' || !/^[0-9a-f-]{36}$/.test(screenshotFileId))
      throw badRequest('Screenshot is invalid.');
    const meta = (await db.get(`files/${screenshotFileId}`))?.data;
    if (!meta || meta['ownerUid'] !== caller.uid || meta['appointmentId'] !== doc.id)
      throw forbidden();
  }

  const writes: FsWrite[] = [];
  if (a.status === 'HELD') {
    // Still ours? A hold that ran out may already belong to someone else.
    const lock = await db.get<LockDoc>(`slotLocks/${a.lockId}`);
    if (!lock || lock.data.appointmentId !== doc.id)
      throw conflict(
        'Your hold ran out and the time was taken. If you already paid, contact the clinic for a refund.',
        'hold_lost',
      );
    writes.push({
      op: 'update',
      path: lock.path,
      data: { status: 'BOOKED', holdExpiresAt: null },
      ifUpdateTime: lock.updateTime,
    });
  }
  const payment = {
    ...a.payment,
    utr,
    screenshotFileId:
      (screenshotFileId as string | undefined) ?? a.payment.screenshotFileId ?? null,
    submittedAt: now(),
  };
  writes.push(
    {
      op: 'update',
      path: doc.path,
      data: { status: 'PAYMENT_SUBMITTED', holdExpiresAt: null, payment, updatedAt: SERVER_TIME },
      ifUpdateTime: doc.updateTime,
    },
    eventWrite(doc.id, 'patient', a.status, 'PAYMENT_SUBMITTED', `UTR ${utr}`),
  );
  await commitOrConflict(db, writes);
  tellDoctor(c.env, c.ctx, a, doc.id, {
    type: 'booking.payment',
    title: `Payment to verify: ${a.patientName}`,
    body: `₹${a.payment.amount} · UTR ${utr} · ${when(a)} · ${a.locationName}`,
  });
  return json({ id: doc.id, status: 'PAYMENT_SUBMITTED' });
};

/**
 * `POST /booking/:id/cancel` (PAT-17, DOC-15): the patient before the cut-off
 * (an unpaid hold any time), the doctor any time. Paid bookings get a pending refund.
 */
export const cancel: Handler = async (c) => {
  const caller = await requireCaller(c.request, c.env);
  const db = new Firestore(c.env);
  const { doc, role } = await loadAppointment(db, c.params['id'], caller, 'either');
  const a = doc.data;
  requireStatus(doc, [
    'HELD',
    'REQUESTED',
    'PAYMENT_SUBMITTED',
    'CONFIRMED',
    'RESCHEDULE_REQUESTED',
  ]);
  const body = await readJson(c.request);
  const v = new Validator(body);
  const reason =
    v.text('reason', 'Reason', role === 'doctor' ? 3 : 0, 300, { optional: role === 'patient' }) ??
    null;
  v.check();
  if (role === 'patient' && a.status !== 'HELD') {
    const settings = await loadSettings(db, a.doctorId);
    if (!beforeCutoff(a.startAt, settings.cancelCutoffHours, now()))
      throw conflict(
        `Bookings can be cancelled online up to ${settings.cancelCutoffHours} hours before. Please call the clinic.`,
        'past_cutoff',
      );
  }
  const refund = paid(a)
    ? { status: 'pending', amount: a.payment.amount, ref: null, note: null, at: null }
    : null;
  await commitOrConflict(db, [
    ...(await releaseLock(db, a.lockId, doc.id)),
    ...(await releaseLock(db, a.reschedule?.lockId, doc.id)),
    {
      op: 'update',
      path: doc.path,
      data: {
        status: 'CANCELLED',
        cancelledBy: role,
        reason,
        reschedule: null,
        holdExpiresAt: null,
        refund,
        updatedAt: SERVER_TIME,
      },
      ifUpdateTime: doc.updateTime,
    },
    eventWrite(doc.id, role, a.status, 'CANCELLED', reason),
  ]);
  c.ctx.waitUntil(dropMeeting(c.env, a.meetingEventId));
  const what = `${when(a)} · ${a.locationName}`;
  if (role === 'patient')
    tellDoctor(
      c.env,
      c.ctx,
      a,
      doc.id,
      {
        type: 'booking.cancelled',
        title: `Cancelled by ${a.patientName}`,
        body: `${what}${refund ? ` · refund ₹${refund.amount} due` : ''}${reason ? `\n${reason}` : ''}`,
      },
      '/doctor/calendar',
    );
  else
    tellPatient(c.env, c.ctx, a, doc.id, {
      type: 'booking.cancelled',
      title: `${a.doctorName} cancelled your appointment`,
      body: `${what}\n${reason ?? ''}${refund ? `\nYour refund of ₹${refund.amount} is being arranged.` : ''}`,
    });
  return json({ id: doc.id, status: 'CANCELLED', refund });
};

/**
 * `POST /booking/:id/reschedule-request` (PAT-16): once per booking, before the
 * cut-off. The new time is held while the original stays booked; the request
 * lapses by itself at the earlier slot's cut-off.
 */
export const requestReschedule: Handler = async (c) => {
  const caller = await requireCaller(c.request, c.env);
  const db = new Firestore(c.env);
  const { doc } = await loadAppointment(db, c.params['id'], caller, 'patient');
  const a = doc.data;
  requireStatus(doc, ['CONFIRMED']);
  if (a.rescheduleCount >= 1)
    throw conflict(
      'This booking has already been rescheduled once. Please call the clinic.',
      'limit',
    );
  const { date, start } = slotBody(await readJson(c.request));
  if (date === a.date && start === a.start) throw badRequest('Pick a different time.');

  const t = now();
  const settings = await loadSettings(db, a.doctorId);
  if (!beforeCutoff(a.startAt, settings.cancelCutoffHours, t))
    throw conflict(
      `Changes are possible up to ${settings.cancelCutoffHours} hours before. Please call the clinic.`,
      'past_cutoff',
    );
  const { query, locks } = await slotContext(db, a.doctorId, a.location, date, settings, t);
  const slot = findBookable(query, start);
  if (!slot) throw conflict('That time is no longer available. Please pick another.', 'slot_taken');
  const earlier = Math.min(new Date(a.startAt).getTime(), slot.startAt.getTime());
  const expiresAt = new Date(earlier - settings.cancelCutoffHours * 3_600_000);
  if (expiresAt <= t)
    throw conflict('That time is too soon to request. Please pick a later one.', 'past_cutoff');

  const newLock = lockId(a.doctorId, a.location, date, start);
  const reschedule = {
    date,
    start,
    end: slot.end,
    startAt: slot.startAt,
    lockId: newLock,
    requestedAt: t,
    expiresAt,
  };
  await commitOrConflict(db, [
    ...takeLock(
      locks.find((l) => l.data.start === start),
      {
        doctorId: a.doctorId,
        location: a.location,
        date,
        start,
        end: slot.end,
        status: 'HELD',
        holdExpiresAt: expiresAt,
        appointmentId: doc.id,
        purpose: 'reschedule',
      },
      t,
    ),
    {
      op: 'update',
      path: doc.path,
      data: { status: 'RESCHEDULE_REQUESTED', reschedule, updatedAt: SERVER_TIME },
      ifUpdateTime: doc.updateTime,
    },
    eventWrite(
      doc.id,
      'patient',
      'CONFIRMED',
      'RESCHEDULE_REQUESTED',
      `Asked for ${when(reschedule)}`,
    ),
  ]);
  tellDoctor(c.env, c.ctx, a, doc.id, {
    type: 'booking.reschedule',
    title: `${a.patientName} asks to reschedule`,
    body: `${when(a)} → ${when(reschedule)} · ${a.locationName}`,
  });
  return json({ id: doc.id, status: 'RESCHEDULE_REQUESTED', reschedule });
};

// ---------------------------------------------------------------- doctor

async function asDoctor(c: RouteContext) {
  const caller = await requireCaller(c.request, c.env, 'doctor');
  const db = new Firestore(c.env);
  const { doc } = await loadAppointment(db, c.params['id'], caller, 'doctor');
  return { caller, db, doc, a: doc.data };
}

/**
 * `POST /booking/:id/confirm` (DOC-12): after checking the money arrived. A UTR
 * already used on another booking is refused unless `force` (the doctor checked).
 */
export const confirm: Handler = async (c) => {
  const { caller, db, doc, a } = await asDoctor(c);
  requireStatus(doc, ['REQUESTED', 'PAYMENT_SUBMITTED']);
  const body = await readJson(c.request);
  if (a.payment.utr && body['force'] !== true) {
    const same = await db.query<StoredAppointment>('appointments', {
      where: [['payment.utr', 'EQUAL', a.payment.utr]],
      limit: 5,
    });
    const others = same.filter((x) => x.id !== doc.id);
    if (others.length)
      throw conflict(
        `UTR ${a.payment.utr} was also given for ${others.length === 1 ? 'another booking' : `${others.length} other bookings`}. Check your bank app before confirming.`,
        'utr_reused',
      );
  }
  const payment = a.payment.mode === 'upi' ? { ...a.payment, verifiedAt: now() } : a.payment;
  const meeting =
    a.location === 'online' && !a.meetingLink ? await createMeeting(c.env, doc.id, a) : null;
  try {
    await commitOrConflict(db, [
      {
        op: 'update',
        path: doc.path,
        data: {
          status: 'CONFIRMED',
          payment,
          ...(meeting ? { meetingLink: meeting.link, meetingEventId: meeting.eventId } : {}),
          updatedAt: SERVER_TIME,
        },
        ifUpdateTime: doc.updateTime,
      },
      careLinkWrite(caller.uid, a, 'booking'),
      eventWrite(doc.id, 'doctor', a.status, 'CONFIRMED'),
    ]);
  } catch (err) {
    if (meeting) c.ctx.waitUntil(dropMeeting(c.env, meeting.eventId));
    throw err;
  }
  const link = meeting?.link ?? a.meetingLink;
  tellPatient(c.env, c.ctx, a, doc.id, {
    type: 'booking.confirmed',
    title: `Confirmed with ${a.doctorName}`,
    body: `${when(a)} · ${a.locationName}${link ? `\nVideo link: ${link}` : ''}`,
  });
  return json({ id: doc.id, status: 'CONFIRMED' });
};

/** `POST /booking/:id/reject` (DOC-12): with a reason; a paid booking gets a pending refund. */
export const reject: Handler = async (c) => {
  const { db, doc, a } = await asDoctor(c);
  requireStatus(doc, ['HELD', 'REQUESTED', 'PAYMENT_SUBMITTED']);
  const v = new Validator(await readJson(c.request));
  const reason = v.text('reason', 'Reason', 3, 300)!;
  v.check();
  const refund = paid(a)
    ? { status: 'pending', amount: a.payment.amount, ref: null, note: null, at: null }
    : null;
  await commitOrConflict(db, [
    ...(await releaseLock(db, a.lockId, doc.id)),
    {
      op: 'update',
      path: doc.path,
      data: { status: 'REJECTED', reason, refund, holdExpiresAt: null, updatedAt: SERVER_TIME },
      ifUpdateTime: doc.updateTime,
    },
    eventWrite(doc.id, 'doctor', a.status, 'REJECTED', reason),
  ]);
  tellPatient(c.env, c.ctx, a, doc.id, {
    type: 'booking.rejected',
    title: `${a.doctorName} could not accept your booking`,
    body: `${when(a)}\n${reason}${refund ? `\nYour refund of ₹${refund.amount} is being arranged.` : ''}`,
  });
  return json({ id: doc.id, status: 'REJECTED', refund });
};

/** `POST /booking/:id/reschedule-decision` (DOC-12): approve swaps the slots; reject keeps the original. */
export const decideReschedule: Handler = async (c) => {
  const { db, doc, a } = await asDoctor(c);
  requireStatus(doc, ['RESCHEDULE_REQUESTED']);
  const r = a.reschedule;
  if (!r) throw conflict('There is no reschedule request.');
  const body = await readJson(c.request);
  const approve = body['approve'] === true;
  const reason = typeof body['reason'] === 'string' ? body['reason'].trim().slice(0, 300) : null;

  const writes: FsWrite[] = [];
  if (approve) {
    const lock = await db.get<LockDoc>(`slotLocks/${r.lockId}`);
    if (!lock || lock.data.appointmentId !== doc.id)
      throw conflict(
        'The requested time was released. Ask the patient to request again.',
        'hold_lost',
      );
    writes.push(
      {
        op: 'update',
        path: lock.path,
        data: { status: 'BOOKED', holdExpiresAt: null, purpose: 'booking' },
        ifUpdateTime: lock.updateTime,
      },
      ...(await releaseLock(db, a.lockId, doc.id)),
      {
        op: 'update',
        path: doc.path,
        data: {
          status: 'CONFIRMED',
          date: r.date,
          start: r.start,
          end: r.end,
          startAt: r.startAt,
          endAt: istInstant(r.date, r.end),
          lockId: r.lockId,
          rescheduleCount: a.rescheduleCount + 1,
          reschedule: null,
          reminders: null,
          updatedAt: SERVER_TIME,
        },
        ifUpdateTime: doc.updateTime,
      },
      eventWrite(doc.id, 'doctor', 'RESCHEDULE_REQUESTED', 'CONFIRMED', `Moved to ${when(r)}`),
    );
  } else {
    writes.push(
      ...(await releaseLock(db, r.lockId, doc.id)),
      {
        op: 'update',
        path: doc.path,
        data: { status: 'CONFIRMED', reschedule: null, updatedAt: SERVER_TIME },
        ifUpdateTime: doc.updateTime,
      },
      eventWrite(
        doc.id,
        'doctor',
        'RESCHEDULE_REQUESTED',
        'CONFIRMED',
        reason ?? 'Request declined',
      ),
    );
  }
  await commitOrConflict(db, writes);
  tellPatient(c.env, c.ctx, a, doc.id, {
    type: 'booking.reschedule',
    title: approve ? `Rescheduled to ${when(r)}` : 'Your reschedule request was declined',
    body: approve
      ? `${a.doctorName} · ${a.locationName}`
      : `Your appointment stays on ${when(a)}.${reason ? `\n${reason}` : ''}`,
  });
  return json({ id: doc.id, status: 'CONFIRMED', approved: approve });
};

/**
 * `POST /booking/:id/reschedule` (DOC-14): the doctor moves a booking to any free
 * time at the same location, with no limit and no approval.
 */
export const reschedule: Handler = async (c) => {
  const { db, doc, a } = await asDoctor(c);
  requireStatus(doc, ['REQUESTED', 'PAYMENT_SUBMITTED', 'CONFIRMED', 'RESCHEDULE_REQUESTED']);
  const { date, start } = slotBody(await readJson(c.request));
  const t = now();
  const startAt = istInstant(date, start);
  if (startAt <= t) throw badRequest('Pick a time in the future.');
  if (date === a.date && start === a.start) throw badRequest('Pick a different time.');
  const length = toMinutes(a.end) - toMinutes(a.start);
  const endMin = toMinutes(start) + length;
  if (endMin > 24 * 60) throw badRequest('The appointment must end the same day.');
  const end = fromMinutes(endMin);

  const newLockId = lockId(a.doctorId, a.location, date, start);
  const existing = await db.get<LockDoc>(`slotLocks/${newLockId}`);
  if (existing?.data.appointmentId === doc.id && existing.data.purpose === 'reschedule') {
    // Same as the patient's pending request: approving is the clearer path.
    throw conflict('That is the time the patient asked for: approve their request instead.');
  }
  await commitOrConflict(db, [
    ...takeLock(
      existing,
      {
        doctorId: a.doctorId,
        location: a.location,
        date,
        start,
        end,
        status: 'BOOKED',
        holdExpiresAt: null,
        appointmentId: doc.id,
        purpose: 'booking',
      },
      t,
    ),
    ...(await releaseLock(db, a.lockId, doc.id)),
    ...(await releaseLock(db, a.reschedule?.lockId, doc.id)),
    {
      op: 'update',
      path: doc.path,
      data: {
        status: a.status === 'RESCHEDULE_REQUESTED' ? 'CONFIRMED' : a.status,
        date,
        start,
        end,
        startAt,
        endAt: istInstant(date, end),
        lockId: newLockId,
        reschedule: null,
        reminders: null,
        updatedAt: SERVER_TIME,
      },
      ifUpdateTime: doc.updateTime,
    },
    eventWrite(
      doc.id,
      'doctor',
      a.status,
      a.status === 'RESCHEDULE_REQUESTED' ? 'CONFIRMED' : a.status,
      `Moved from ${when(a)} to ${when({ date, start })}`,
    ),
  ]);
  tellPatient(c.env, c.ctx, a, doc.id, {
    type: 'booking.reschedule',
    title: `${a.doctorName} moved your appointment`,
    body: `New time: ${when({ date, start })} · ${a.locationName} (was ${when(a)})`,
  });
  return json({ id: doc.id, date, start, end });
};

/** `POST /booking/:id/status` (DOC-16): check in, completed, or no-show, on or after the day. */
export const setVisitStatus: Handler = async (c) => {
  const { db, doc, a } = await asDoctor(c);
  const to = (await readJson(c.request))['status'] as AppointmentStatus;
  const allowed: Partial<Record<AppointmentStatus, AppointmentStatus[]>> = {
    CHECKED_IN: ['CONFIRMED', 'RESCHEDULE_REQUESTED'],
    COMPLETED: ['CONFIRMED', 'CHECKED_IN', 'RESCHEDULE_REQUESTED'],
    NO_SHOW: ['CONFIRMED', 'CHECKED_IN', 'RESCHEDULE_REQUESTED'],
  };
  const from = allowed[to];
  if (!from) throw badRequest('Unknown status.');
  requireStatus(doc, from);
  if (a.date > todayIst(now())) throw conflict('This can be set on the day of the appointment.');
  await commitOrConflict(db, [
    ...(await releaseLock(db, a.reschedule?.lockId, doc.id)),
    {
      op: 'update',
      path: doc.path,
      data: {
        status: to,
        reschedule: null,
        ...(to === 'CHECKED_IN' ? { checkedInAt: SERVER_TIME } : {}),
        updatedAt: SERVER_TIME,
      },
      ifUpdateTime: doc.updateTime,
    },
    eventWrite(doc.id, 'doctor', a.status, to),
  ]);
  return json({ id: doc.id, status: to });
};

/**
 * `POST /booking/:id/call` (DOC-16): the doctor calls the patient in. Checks them
 * in if the desk had not, and tells the patient (in-app and push, no email).
 */
export const callIn: Handler = async (c) => {
  const { db, doc, a } = await asDoctor(c);
  requireStatus(doc, ['CONFIRMED', 'CHECKED_IN', 'RESCHEDULE_REQUESTED']);
  if (a.date !== todayIst(now())) throw conflict('Patients can be called in on the day only.');
  await commitOrConflict(db, [
    ...(await releaseLock(db, a.reschedule?.lockId, doc.id)),
    {
      op: 'update',
      path: doc.path,
      data: {
        status: 'CHECKED_IN',
        reschedule: null,
        ...(a.checkedInAt ? {} : { checkedInAt: SERVER_TIME }),
        calledAt: SERVER_TIME,
        updatedAt: SERVER_TIME,
      },
      ifUpdateTime: doc.updateTime,
    },
    eventWrite(doc.id, 'doctor', a.status, 'CHECKED_IN', 'Called in'),
  ]);
  if (a.patientAccountUid)
    c.ctx.waitUntil(
      notify(c.env, {
        uid: a.patientAccountUid,
        type: 'queue.called',
        title: `${a.doctorName} will see you now`,
        body: `Please come in. ${a.locationName}`,
        link: `/patient/appointments/${doc.id}`,
      }),
    );
  return json({ id: doc.id, status: 'CHECKED_IN' });
};

/**
 * `POST /booking/running-late` (DOC-16): tells everyone still waiting today at one
 * place that the doctor is running late. Each visit keeps the latest notice so the
 * patient's page shows it too.
 */
export const runningLate: Handler = async (c) => {
  const caller = await requireCaller(c.request, c.env, 'doctor');
  const body = await readJson(c.request);
  const v = new Validator(body);
  const location = v.id('location', 'Place')!;
  v.check();
  const minutes = body['minutes'];
  if (!LATE_MINUTES.includes(minutes as (typeof LATE_MINUTES)[number]))
    throw badRequest('Choose how late you are running.');
  const db = new Firestore(c.env);
  const today = todayIst(now());
  const rows = await db.query<StoredAppointment>('appointments', {
    where: [
      ['doctorUid', 'EQUAL', caller.uid],
      ['date', 'EQUAL', today],
    ],
    limit: 300,
  });
  const cutoff = now().getTime() - 3 * 3_600_000;
  const waiting = rows.filter(
    (r) =>
      r.data.location === location &&
      ['CONFIRMED', 'CHECKED_IN', 'RESCHEDULE_REQUESTED'].includes(r.data.status) &&
      !r.data.calledAt &&
      new Date(r.data.startAt).getTime() > cutoff,
  );
  if (!waiting.length) return json({ notified: 0 });
  const at = now();
  for (const r of waiting) {
    await db
      .commit([
        {
          op: 'update',
          path: r.path,
          data: { runningLate: { minutes, at }, updatedAt: SERVER_TIME },
          ifUpdateTime: r.updateTime,
        },
      ])
      .catch((err) => console.error(`running-late: ${r.id} not updated`, err));
    tellPatient(c.env, c.ctx, r.data, r.id, {
      type: 'queue.late',
      title: `${r.data.doctorName} is running about ${minutes} min late`,
      body: `Your ${r.data.start} appointment at ${r.data.locationName} may start later. Sorry for the wait.`,
    });
  }
  return json({ notified: waiting.length });
};

/** `POST /booking/:id/refund` (DOC-15): the doctor records the refund they sent. */
export const markRefunded: Handler = async (c) => {
  const { db, doc, a } = await asDoctor(c);
  if (a.refund?.status !== 'pending') throw conflict('No refund is pending on this booking.');
  const v = new Validator(await readJson(c.request));
  const ref = v.text('ref', 'Refund reference', 3, 60)!;
  const note = v.text('note', 'Note', 0, 300, { optional: true }) ?? null;
  v.check();
  await commitOrConflict(db, [
    {
      op: 'update',
      path: doc.path,
      data: {
        refund: { ...a.refund, status: 'refunded', ref, note, at: now() },
        updatedAt: SERVER_TIME,
      },
      ifUpdateTime: doc.updateTime,
    },
    eventWrite(doc.id, 'doctor', a.status, a.status, `Refunded ₹${a.refund.amount} (${ref})`),
  ]);
  tellPatient(c.env, c.ctx, a, doc.id, {
    type: 'booking.refunded',
    title: `Refund sent: ₹${a.refund.amount}`,
    body: `${a.doctorName} refunded your booking for ${when(a)}. Reference: ${ref}${note ? `\n${note}` : ''}`,
  });
  return json({ id: doc.id, refund: 'refunded' });
};

/**
 * `POST /booking/:id/meeting` (DOC-18): the doctor sets the video link of an online
 * consultation, `{ link }` to use their own (e.g. a personal Meet or Zoom room) or
 * `{}` for a new generated one. The patient is told.
 */
export const setMeeting: Handler = async (c) => {
  const { db, doc, a } = await asDoctor(c);
  requireStatus(doc, ['CONFIRMED', 'RESCHEDULE_REQUESTED', 'CHECKED_IN']);
  if (a.location !== 'online') throw badRequest('Only online consultations have a video link.');
  const body = await readJson(c.request);
  let meeting: { link: string; eventId: string | null };
  if (body['link'] !== undefined && body['link'] !== null && body['link'] !== '') {
    const link = cleanMeetingLink(body['link']);
    if (!link)
      throw badRequest('Paste the full meeting link, starting with https://', {
        link: 'Paste the full meeting link, starting with https://',
      });
    meeting = { link, eventId: null };
  } else {
    meeting = await createMeeting(c.env, doc.id, a);
  }
  try {
    await commitOrConflict(db, [
      {
        op: 'update',
        path: doc.path,
        data: {
          meetingLink: meeting.link,
          meetingEventId: meeting.eventId,
          updatedAt: SERVER_TIME,
        },
        ifUpdateTime: doc.updateTime,
      },
    ]);
  } catch (err) {
    c.ctx.waitUntil(dropMeeting(c.env, meeting.eventId));
    throw err;
  }
  if (a.meetingEventId !== meeting.eventId) c.ctx.waitUntil(dropMeeting(c.env, a.meetingEventId));
  tellPatient(c.env, c.ctx, a, doc.id, {
    type: 'booking.meeting',
    title: `Video link for your consultation with ${a.doctorName}`,
    body: `${when(a)}\nJoin: ${meeting.link}`,
  });
  return json({ id: doc.id, meetingLink: meeting.link });
};

/**
 * `POST /booking/walk-in` (DOC-17): a confirmed booking the doctor enters for a
 * phone or walk-in patient: a new patient record, or one they already treat.
 */
export const walkIn: Handler = async (c) => {
  const caller = await requireCaller(c.request, c.env, 'doctor');
  const body = await readJson(c.request);
  const v = new Validator(body);
  const doctorId = v.id('doctorId', 'Doctor')!;
  const location = v.id('location', 'Location')!;
  const existingPatientId = v.id('patientId', 'Patient', { optional: true });
  const name = existingPatientId ? undefined : v.text('name', 'Name', 2, 100);
  const phone = existingPatientId ? undefined : v.phone('phone');
  const email = existingPatientId ? undefined : v.email('email', { optional: true });
  const note = v.text('note', 'Note', 0, 300, { optional: true }) ?? null;
  v.check();
  const { date, start } = slotBody(body);
  const type = (body['type'] ?? 'new') as ConsultType;
  if (!(type in CONSULT_TYPES)) throw badRequest('Choose the kind of consultation.');
  const minutes = Number(body['minutes'] ?? 15);
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 240)
    throw badRequest('Length must be 5 to 240 minutes.');
  const endMin = toMinutes(start) + minutes;
  if (endMin > 24 * 60) throw badRequest('The appointment must end the same day.');
  const end = fromMinutes(endMin);

  const db = new Firestore(c.env);
  const doctor = await db.get<{
    uid?: string;
    firstName?: string;
    lastName?: string;
    fees?: Record<string, number>;
  }>(`doctors/${doctorId}`);
  if (!doctor || (doctor.data.uid ?? doctor.id) !== caller.uid) throw forbidden();
  const fee = Math.max(0, Number(body['amount'] ?? doctor.data.fees?.[location] ?? 0));
  if (!Number.isInteger(fee) || fee > 100_000) throw badRequest('Enter the fee in whole rupees.');
  const payAt: PaymentMode = fee === 0 ? 'free' : body['payAt'] === 'upi' ? 'upi' : 'clinic';

  let patientId: string;
  let patient: PatientDoc;
  const writes: FsWrite[] = [];
  if (existingPatientId) {
    const [p, link] = await Promise.all([
      db.get<PatientDoc>(`patients/${existingPatientId}`),
      db.get(`careLinks/${caller.uid}_${existingPatientId}`),
    ]);
    if (!p || !link) throw forbidden('You can only book for patients you already treat.');
    patientId = existingPatientId;
    patient = p.data;
  } else {
    patientId = newId();
    patient = { name, phone, email: email ?? null, accountUid: null, ownerUid: null };
    writes.push({
      op: 'create',
      path: `patients/${patientId}`,
      data: { ...patient, createdByDoctorUid: caller.uid, createdAt: SERVER_TIME },
    });
  }

  const t = now();
  const id = newId();
  const existing = await db.get<LockDoc>(`slotLocks/${lockId(doctorId, location, date, start)}`);
  const appointment: StoredAppointment = {
    doctorId,
    doctorUid: caller.uid,
    doctorName: doctorName(doctor.data),
    patientId,
    patientAccountUid: viewerUid(patient),
    patientName: patient.name ?? 'Patient',
    patientPhone: patient.phone ?? null,
    patientEmail: patient.email ?? null,
    location,
    locationName: await locationName(db, location),
    date,
    start,
    end,
    startAt: istInstant(date, start),
    endAt: istInstant(date, end),
    type,
    note,
    status: 'CONFIRMED',
    lockId: lockId(doctorId, location, date, start),
    holdExpiresAt: null,
    payment: {
      mode: payAt,
      amount: fee,
      ref: paymentRef(),
      utr: null,
      submittedAt: null,
      verifiedAt: null,
    },
    refund: null,
    rescheduleCount: 0,
    reschedule: null,
    reason: null,
    cancelledBy: null,
    meetingLink: null,
    meetingEventId: null,
    source: 'walk-in',
  };
  if (location === 'online') {
    const meeting = await createMeeting(c.env, id, appointment);
    appointment.meetingLink = meeting.link;
    appointment.meetingEventId = meeting.eventId;
  }
  writes.push(
    ...takeLock(
      existing,
      {
        doctorId,
        location,
        date,
        start,
        end,
        status: 'BOOKED',
        holdExpiresAt: null,
        appointmentId: id,
        purpose: 'booking',
      },
      t,
    ),
    {
      op: 'create',
      path: `appointments/${id}`,
      data: { ...appointment, createdAt: SERVER_TIME, updatedAt: SERVER_TIME },
    },
    careLinkWrite(caller.uid, appointment, 'walk-in'),
    eventWrite(id, 'doctor', null, 'CONFIRMED', 'Walk-in / phone booking'),
  );
  try {
    await commitOrConflict(db, writes);
  } catch (err) {
    c.ctx.waitUntil(dropMeeting(c.env, appointment.meetingEventId));
    throw err;
  }
  if (appointment.patientAccountUid)
    tellPatient(c.env, c.ctx, appointment, id, {
      type: 'booking.confirmed',
      title: `Booked with ${appointment.doctorName}`,
      body: `${when(appointment)} · ${appointment.locationName}${appointment.meetingLink ? `\nVideo link: ${appointment.meetingLink}` : ''}`,
    });
  return json({ id, patientId, status: 'CONFIRMED' }, 201);
};

/**
 * Lets the doctor see this patient's records (PRD §4); refreshed on every booking.
 * Carries the name, phone and date so the doctor's patient list is one query.
 */
function careLinkWrite(
  doctorUid: string,
  a: Pick<StoredAppointment, 'patientId' | 'patientName' | 'patientPhone' | 'date'>,
  source: string,
): FsWrite {
  return {
    op: 'set',
    path: `careLinks/${doctorUid}_${a.patientId}`,
    data: {
      doctorUid,
      patientId: a.patientId,
      patientName: a.patientName,
      patientPhone: a.patientPhone ?? null,
      lastBookedDate: a.date,
      source,
      updatedAt: SERVER_TIME,
    },
  };
}

export type { Caller, FsDoc };

// ---------------------------------------------------------------- reads

/**
 * `GET /booking/slots?doctorId=&location=&date=` (public, PAT-11): the day's
 * slots and the booking terms for that location. Computed here because the
 * doctor's policy and payment settings are private (never readable by patients).
 */
export const slots: Handler = async (c) => {
  const q = c.url.searchParams;
  const doctorId = q.get('doctorId') ?? '';
  const location = q.get('location') ?? '';
  const date = q.get('date') ?? '';
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(doctorId) || !/^[A-Za-z0-9_-]{1,128}$/.test(location))
    throw badRequest('Choose a doctor and location.');
  if (!isDate(date)) throw badRequest('Choose a date.');
  const db = new Firestore(c.env);
  const doctor = await loadDoctor(db, doctorId);
  const offered =
    location === 'online'
      ? doctor.data.fees?.['online'] !== undefined
      : (doctor.data.clinicIds ?? []).includes(location);
  if (!offered) throw badRequest('This doctor does not consult there.');
  const settings = await loadSettings(db, doctorId);
  const { query } = await slotContext(db, doctorId, location, date, settings, now());
  const fee = Math.max(0, Number(doctor.data.fees?.[location] ?? 0));
  const payAtClinic =
    fee > 0 && (location === 'online' ? !settings.onlinePrepay : !!settings.payAtClinic[location]);
  return json({
    date,
    slots: computeSlotsPublic(query),
    terms: {
      fee,
      upi: fee > 0 && !!settings.upiId,
      payAtClinic,
      paymentWindowMinutes: settings.paymentWindowMinutes,
      bookingHorizonDays: settings.bookingHorizonDays,
      minLeadHours: settings.minLeadHours,
      cancelCutoffHours: settings.cancelCutoffHours,
    },
  });
};

/** `GET /booking/:id/checkout` (PAT-13): where and how much to pay, for the patient. */
export const checkout: Handler = async (c) => {
  const caller = await requireCaller(c.request, c.env);
  const db = new Firestore(c.env);
  const { doc } = await loadAppointment(db, c.params['id'], caller, 'patient');
  const a = doc.data;
  if (a.payment.mode !== 'upi') throw conflict('This booking is not paid by UPI.');
  const s = await loadSettings(db, a.doctorId);
  return json({
    upiId: s.upiId ?? null,
    payeeName: s.payeeName ?? a.doctorName,
    qrImageUrl: s.qrImageUrl ?? null,
    amount: a.payment.amount,
    ref: a.payment.ref,
    holdExpiresAt: a.holdExpiresAt ?? null,
    cancelCutoffHours: s.cancelCutoffHours,
  });
};

/** `GET /booking/:id/policy`: the cut-off that applies to one booking (patient or doctor). */
export const policy: Handler = async (c) => {
  const caller = await requireCaller(c.request, c.env);
  const db = new Firestore(c.env);
  const { doc } = await loadAppointment(db, c.params['id'], caller, 'either');
  const s = await loadSettings(db, doc.data.doctorId);
  return json({ cancelCutoffHours: s.cancelCutoffHours });
};

function computeSlotsPublic(query: Parameters<typeof findBookable>[0]) {
  return computeSlots(query).map(({ start, end, available }) => ({ start, end, available }));
}
