import {
  FEEDBACK_REPLY_MAX,
  FEEDBACK_TEXT_MAX,
  FEEDBACK_WINDOW_DAYS,
  publicName,
  type VisitFeedback,
} from '../../../../src/app/data/engagement/feedback';
import { addDaysIso } from '../../../../src/app/data/booking/slots';
import { requireCaller } from '../auth';
import { commitOrConflict, conflict, todayIst, type StoredAppointment } from '../booking/engine';
import { Firestore, FirestoreError, type FsWrite } from '../firestore/client';
import { SERVER_TIME } from '../firestore/values';
import { badRequest, forbidden, json, notFound, readJson } from '../http';
import { notify } from '../notify';
import type { Env } from '../env';
import type { Handler } from '../router';
import { Validator } from '../validate';

type Stored = Omit<VisitFeedback, 'id'>;
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

/** `POST /feedback` (PAT-36): the patient rates a completed visit, once. */
export const submitFeedback: Handler = async (c) => {
  const caller = await requireCaller(c.request, c.env);
  const body = await readJson(c.request);
  const v = new Validator(body);
  const appointmentId = v.id('appointmentId', 'Appointment')!;
  const text = v.text('text', 'Your feedback', 0, FEEDBACK_TEXT_MAX) ?? '';
  v.check();
  const rating = body['rating'];
  if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5)
    throw badRequest('Choose a rating from 1 to 5 stars.', { rating: 'Choose a rating.' });
  const publishConsent = body['publishConsent'] === true;
  if (publishConsent && text.length < 10)
    throw badRequest('Write a few words if you would like it shown on the website.', {
      text: 'Write at least a few words.',
    });

  const db = new Firestore(c.env);
  const appt = await db.get<StoredAppointment>(`appointments/${appointmentId}`);
  if (!appt || appt.data.patientAccountUid !== caller.uid) throw notFound();
  const a = appt.data;
  if (a.status !== 'COMPLETED')
    throw conflict('Feedback opens once the visit is marked complete.', 'wrong_status');
  if (a.date < addDaysIso(todayIst(new Date()), -FEEDBACK_WINDOW_DAYS))
    throw conflict('Feedback for this visit has closed.', 'closed');

  const doc: Stored = {
    appointmentId,
    doctorId: a.doctorId,
    doctorUid: a.doctorUid,
    doctorName: a.doctorName,
    patientId: a.patientId,
    patientAccountUid: caller.uid,
    patientName: a.patientName,
    location: a.location,
    locationName: a.locationName,
    date: a.date,
    rating,
    text,
    publishConsent,
    doctorReply: null,
    repliedAt: null,
    testimonialStatus: 'none',
  };
  try {
    await db.create(`feedback/${appointmentId}`, {
      ...doc,
      createdAt: SERVER_TIME,
      updatedAt: SERVER_TIME,
    });
  } catch (err) {
    if (err instanceof FirestoreError && err.alreadyExists)
      throw conflict('You have already given feedback for this visit.', 'exists');
    throw err;
  }
  c.ctx.waitUntil(
    notify(c.env, {
      uid: a.doctorUid,
      type: 'feedback.new',
      title: `${'★'.repeat(rating)} feedback from ${a.patientName}`,
      body: text ? text.slice(0, 200) : `Visit on ${a.date}`,
      link: '/doctor/feedback',
    }),
  );
  return json({ id: appointmentId }, 201);
};

/** `POST /feedback/:id/reply` (DOC-31): the doctor's reply, shown to the patient. */
export const replyFeedback: Handler = async (c) => {
  const caller = await requireCaller(c.request, c.env, 'doctor');
  const { db, fb } = await ownFeedback(c.params['id'], c.env);
  if (fb.data.doctorUid !== caller.uid) throw notFound();
  const v = new Validator(await readJson(c.request));
  const reply = v.text('reply', 'Reply', 0, FEEDBACK_REPLY_MAX) ?? '';
  v.check();
  const writes: FsWrite[] = [
    {
      op: 'update',
      path: fb.path,
      data: {
        doctorReply: reply || null,
        repliedAt: reply ? SERVER_TIME : null,
        updatedAt: SERVER_TIME,
      },
      ifUpdateTime: fb.updateTime,
    },
  ];
  await commitOrConflict(db, writes);
  if (reply && !fb.data.doctorReply)
    c.ctx.waitUntil(
      notify(c.env, {
        uid: fb.data.patientAccountUid,
        type: 'feedback.reply',
        title: `${fb.data.doctorName} replied to your feedback`,
        body: reply.slice(0, 200),
        link: `/patient/appointments/${fb.data.appointmentId}`,
      }),
    );
  return json({ ok: true });
};

/**
 * `POST /feedback/:id/publish` (DOC-31, HERO-8): show or hide as a testimonial.
 * Showing needs the patient's consent; the public copy has no surname or contact.
 */
export const publishFeedback: Handler = async (c) => {
  const caller = await requireCaller(c.request, c.env, 'doctor');
  const { db, fb } = await ownFeedback(c.params['id'], c.env);
  if (fb.data.doctorUid !== caller.uid) throw notFound();
  const show = (await readJson(c.request))['publish'] === true;
  if (show && !fb.data.publishConsent)
    throw forbidden('The patient did not agree to show this on the website.');
  if (show && fb.data.text.trim().length < 10)
    throw badRequest('This feedback has no written comment to show.');
  const writes = testimonialWrites(fb.path, fb.updateTime, fb.data, show);
  await commitOrConflict(db, writes);
  return json({ testimonialStatus: writes[0].data['testimonialStatus'] });
};

/** `POST /feedback/:id/consent` (DPDP): the patient changes their mind; withdrawing hides it at once. */
export const feedbackConsent: Handler = async (c) => {
  const caller = await requireCaller(c.request, c.env);
  const { db, fb } = await ownFeedback(c.params['id'], c.env);
  if (fb.data.patientAccountUid !== caller.uid) throw notFound();
  const consent = (await readJson(c.request))['publishConsent'] === true;
  const writes = consent
    ? [
        {
          op: 'update' as const,
          path: fb.path,
          data: { publishConsent: true, updatedAt: SERVER_TIME },
          ifUpdateTime: fb.updateTime,
        },
      ]
    : testimonialWrites(fb.path, fb.updateTime, fb.data, false);
  if (!consent) writes[0].data['publishConsent'] = false;
  await commitOrConflict(db, writes);
  return json({ publishConsent: consent });
};

async function ownFeedback(id: string | undefined, env: Env) {
  if (!id || !ID_RE.test(id)) throw notFound();
  const db = new Firestore(env);
  const fb = await db.get<Stored>(`feedback/${id}`);
  // Legacy site feedback (no appointmentId) is not managed here.
  if (!fb || !fb.data.appointmentId) throw notFound();
  return { db, fb };
}

/**
 * Marks the feedback shown/hidden and writes the public copy. Hiding something
 * that was never shown only updates the feedback (no empty testimonial).
 */
function testimonialWrites(
  path: string,
  updateTime: string | undefined,
  fb: Stored,
  show: boolean,
): [FsWrite & { op: 'update' }, ...FsWrite[]] {
  const mark: FsWrite & { op: 'update' } = {
    op: 'update',
    path,
    data: {
      testimonialStatus: show ? 'published' : fb.testimonialStatus === 'none' ? 'none' : 'hidden',
      updatedAt: SERVER_TIME,
    },
    ifUpdateTime: updateTime,
  };
  if (!show && fb.testimonialStatus === 'none') return [mark];
  return [
    mark,
    {
      op: 'set',
      path: `testimonials/${fb.appointmentId}`,
      data: {
        displayName: publicName(fb.patientName),
        ratings: fb.rating,
        details: fb.text,
        doctorId: fb.doctorId,
        doctorUid: fb.doctorUid,
        doctorName: fb.doctorName,
        clinicName: fb.location === 'online' ? 'Online consultation' : fb.locationName,
        feedbackId: fb.appointmentId,
        published: show,
        publishedAt: show ? SERVER_TIME : null,
      },
    },
  ];
}
