import { optionalCaller } from '../auth';
import { FirestoreError, Firestore } from '../firestore/client';
import { SERVER_TIME } from '../firestore/values';
import { badRequest, json, readJson } from '../http';
import { notify } from '../notify';
import type { Handler, RouteContext } from '../router';
import { verifyTurnstile } from '../turnstile';
import { Validator } from '../validate';

/**
 * Public forms (PRD §8.6). Each request: honeypot → Turnstile → validate →
 * one Firestore write → notify. The optional `Idempotency-Key` header becomes
 * the document ID, so a retried submission never creates a duplicate.
 */

/** `POST /forms/contact` and `POST /forms/ask-doctor` → `queries/{id}`. */
export const submitQuery =
  (kind: 'general' | 'doctor'): Handler =>
  async (c) => {
    const body = await readJson(c.request);
    if (isBot(body)) return accepted(docId(c));
    await verifyTurnstile(body['turnstileToken'], c.request, c.env);

    const v = new Validator(body);
    const name = v.text('name', 'Name', 2, 100)!;
    const email = v.email('email')!;
    const phone = v.phone('phone')!;
    const message = v.text('message', 'Message', 2, 2000)!;
    const doctorId = kind === 'doctor' ? v.id('doctorId', 'Doctor')! : undefined;
    v.check();

    const db = new Firestore(c.env);
    let doctor: Record<string, unknown> | null = null;
    if (doctorId) {
      doctor = (await db.get(`doctors/${doctorId}`))?.data ?? null;
      if (!doctor)
        throw badRequest('This doctor is not available.', { doctorId: 'Unknown doctor.' });
    }

    const id = docId(c);
    // Lets the doctor read questions addressed to them (rules check `doctorUid`).
    const doctorUid = typeof doctor?.['uid'] === 'string' ? doctor['uid'] : undefined;
    // Field names match the legacy admin portal so it keeps working until cutover (P10).
    const created = await createOnce(db, `queries/${id}`, {
      type: kind,
      patientName: name,
      patientEmail: email,
      patientMobileNo: phone,
      message,
      doctorId,
      ...(doctorUid ? { doctorUid } : {}),
      status: 'pending',
      createdAt: SERVER_TIME,
    });

    if (created) {
      const who = doctor
        ? `Dr. ${String(doctor['firstName'] ?? '')} ${String(doctor['lastName'] ?? '')}`.trim()
        : null;
      const text = `${name} <${email}>, ${phone}\n\n${message}`;
      c.ctx.waitUntil(
        notify(c.env, {
          email: c.env.ADMIN_NOTIFY_EMAIL,
          replyTo: email,
          type: 'query.created',
          title: who ? `New question for ${who}` : `New enquiry from ${name}`,
          body: text,
          link: '/admin/queries',
        }),
      );
      if (doctorUid) {
        c.ctx.waitUntil(
          notify(c.env, {
            uid: doctorUid,
            type: 'query.created',
            title: `New question from ${name}`,
            body: message,
            link: '/doctor/questions',
          }),
        );
      }
    }
    return accepted(id);
  };

/** `POST /forms/app-feedback` → `appFeedback/{id}`; signed-in users are linked by uid. */
export const submitAppFeedback: Handler = async (c) => {
  const body = await readJson(c.request);
  if (isBot(body)) return accepted(docId(c));
  await verifyTurnstile(body['turnstileToken'], c.request, c.env);
  const caller = await optionalCaller(c.request, c.env);

  const v = new Validator(body);
  const message = v.text('message', 'Message', 2, 2000)!;
  const page = v.text('page', 'Page', 1, 200, { optional: true });
  v.check();

  const id = docId(c);
  await createOnce(new Firestore(c.env), `appFeedback/${id}`, {
    message,
    page: page ?? null,
    userUid: caller?.uid ?? null,
    status: 'new',
    createdAt: SERVER_TIME,
  });
  return accepted(id);
};

/** Honeypot: real users never fill the hidden `website` field. Bots get a fake success. */
function isBot(body: Record<string, unknown>): boolean {
  return typeof body['website'] === 'string' && body['website'].trim() !== '';
}

function docId(c: RouteContext): string {
  const key = c.request.headers.get('idempotency-key');
  return key && /^[A-Za-z0-9_-]{16,64}$/.test(key) ? key : crypto.randomUUID();
}

/** Creates the doc; returns `false` if it already existed (a retried request). */
async function createOnce(
  db: Firestore,
  path: string,
  data: Record<string, unknown>,
): Promise<boolean> {
  try {
    await db.create(path, data);
    return true;
  } catch (err) {
    if (err instanceof FirestoreError && err.alreadyExists) return false;
    throw err;
  }
}

function accepted(id: string): Response {
  return json({ id }, 201);
}
