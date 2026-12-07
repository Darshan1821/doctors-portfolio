import { requireCaller } from '../auth';
import { Firestore } from '../firestore/client';
import { SERVER_TIME } from '../firestore/values';
import { HttpError, badRequest, json, readJson } from '../http';
import { notify } from '../notify';
import type { Handler } from '../router';
import { Validator, clean } from '../validate';

interface StoredApplication {
  status?: 'pending' | 'approved' | 'rejected';
}

interface FileMeta {
  purpose?: string;
  ownerUid?: string;
}

/**
 * Reads a list of short strings (qualifications, specialisations, languages).
 * Accepts an array or a comma-separated string; trims, de-duplicates, caps.
 */
function list(
  body: Record<string, unknown>,
  field: string,
  errors: Record<string, string>,
  { min, max, label }: { min: number; max: number; label: string },
): string[] {
  const raw = body[field];
  const items = (Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : [])
    .filter((x): x is string => typeof x === 'string')
    .map((x) => clean(x))
    .filter(Boolean);
  const unique = [...new Set(items)];
  if (unique.length < min) errors[field] = `Add at least ${min} ${label.toLowerCase()}.`;
  else if (unique.length > max) errors[field] = `At most ${max} ${label.toLowerCase()}.`;
  else if (unique.some((x) => x.length > 60))
    errors[field] = `Keep each entry under 60 characters.`;
  return unique;
}

/**
 * `POST /doctor/application`: create or resubmit the caller's doctor application
 * (PRD DOC-1, DOC-2, §6.3). The certificate is uploaded first through `POST /files`
 * and referenced here by id. The clinic inbox is notified.
 *
 * Going through the Worker (rather than a direct Firestore write) lets a rejected
 * applicant resubmit, checks the certificate belongs to them, and sends the email.
 */
export const submitApplication: Handler = async (c) => {
  const caller = await requireCaller(c.request, c.env);
  if (caller.doctor) throw new HttpError(409, 'conflict', 'You are already an approved doctor.');

  const body = await readJson(c.request);
  const v = new Validator(body);
  const firstName = v.text('firstName', 'First name', 1, 60)!;
  const lastName = v.text('lastName', 'Last name', 1, 60)!;
  const phone = v.phone('phone')!;
  const designation = v.text('designation', 'Designation', 2, 80)!;
  const regNumber = v.text('registrationNumber', 'Registration number', 3, 40)!;
  const council = v.text('council', 'Council', 2, 80)!;
  const certificateFileId = v.id('certificateFileId', 'Registration certificate')!;
  v.check();

  const errors: Record<string, string> = {};
  const qualifications = list(body, 'qualifications', errors, {
    min: 1,
    max: 10,
    label: 'Qualifications',
  });
  const specializations = list(body, 'specializations', errors, {
    min: 0,
    max: 12,
    label: 'Specialisations',
  });
  const experience = Number(body['experienceYears']);
  if (!Number.isInteger(experience) || experience < 0 || experience > 70)
    errors['experienceYears'] = 'Enter whole years between 0 and 70.';
  if (Object.keys(errors).length) throw badRequest('Some fields need attention.', errors);

  const db = new Firestore(c.env);
  const file = (await db.get<FileMeta>(`files/${certificateFileId}`))?.data;
  if (!file || file.purpose !== 'certificate' || file.ownerUid !== caller.uid)
    throw badRequest('Some fields need attention.', {
      certificateFileId: 'Upload your registration certificate again.',
    });

  const path = `doctorApplications/${caller.uid}`;
  const existing = (await db.get<StoredApplication>(path))?.data;
  if (existing?.status === 'approved')
    throw new HttpError(409, 'conflict', 'Your application is already approved.');

  await db.commit([
    {
      op: 'set',
      path,
      data: {
        uid: caller.uid,
        firstName,
        lastName,
        email: caller.email,
        phone,
        designation,
        qualifications,
        specializations,
        experienceYears: experience,
        registration: { number: regNumber, council },
        certificateFileId,
        status: 'pending',
        reviewNote: null,
        reviewedBy: null,
        reviewedAt: null,
        submittedAt: SERVER_TIME,
        resubmitted: existing?.status === 'rejected',
      },
    },
  ]);

  if (c.env.ADMIN_NOTIFY_EMAIL) {
    const resubmitted = existing?.status === 'rejected';
    c.ctx.waitUntil(
      notify(c.env, {
        email: c.env.ADMIN_NOTIFY_EMAIL,
        replyTo: caller.email ?? undefined,
        type: 'doctor.application',
        title: `${resubmitted ? 'Resubmitted' : 'New'} doctor application: Dr. ${firstName} ${lastName}`,
        body: `${designation}, ${qualifications.join(', ')}. Registration ${regNumber} (${council}). Review it in the admin area.`,
        link: '/admin/doctors',
      }),
    );
  }
  return json({ ok: true, status: 'pending' });
};
