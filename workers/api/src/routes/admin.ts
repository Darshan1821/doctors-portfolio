import { auditWrite } from '../admin/audit';
import { requireCaller } from '../auth';
import { Firestore, type FsWrite } from '../firestore/client';
import { SERVER_TIME } from '../firestore/values';
import { Identity, IdentityError } from '../google/identity';
import { HttpError, badRequest, json, notFound, readJson } from '../http';
import { notify } from '../notify';
import type { Handler, RouteContext } from '../router';
import { Validator } from '../validate';

/**
 * Admin actions that change who may do what (PRD §5.4, §8.6). Each one checks the
 * caller's `admin` claim, commits the Firestore change together with an `auditLog`
 * entry, then updates the Firebase Auth custom claims.
 *
 * Ordering: Firestore first, claims second. If the claims call fails, the admin
 * simply retries; every action is idempotent.
 */

interface Application {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  designation?: string;
  qualifications?: string[];
  specializations?: string[];
  experienceYears?: number;
  registration?: { number?: string; council?: string };
  status?: 'pending' | 'approved' | 'rejected';
}

interface DoctorDoc {
  uid?: string;
  firstName?: string;
  lastName?: string;
  status?: boolean;
}

const UID = /^[A-Za-z0-9_-]{1,128}$/;
function uidParam(c: RouteContext, key = 'uid'): string {
  const v = c.params[key] ?? '';
  if (!UID.test(v)) throw badRequest('Invalid id.');
  return v;
}

const fullName = (d: { firstName?: string; lastName?: string }) =>
  `Dr. ${d.firstName ?? ''} ${d.lastName ?? ''}`.replace(/\s+/g, ' ').trim();

/** `POST /admin/doctors/:uid/approve`: claim `doctor`, create the (unpublished) profile. */
export const approveDoctor: Handler = async (c) => {
  const admin = await requireCaller(c.request, c.env, 'admin');
  const uid = uidParam(c);
  const db = new Firestore(c.env);
  const app = (await db.get<Application>(`doctorApplications/${uid}`))?.data;
  if (!app) throw notFound('Application not found.');

  if (app.status !== 'approved') {
    const writes: FsWrite[] = [
      {
        op: 'update',
        path: `doctorApplications/${uid}`,
        data: {
          status: 'approved',
          reviewNote: null,
          reviewedBy: admin.uid,
          reviewedAt: SERVER_TIME,
        },
      },
      auditWrite(admin, 'doctor.approve', { type: 'application', id: uid, label: fullName(app) }),
    ];
    if (!(await db.get(`doctors/${uid}`))) {
      writes.push({
        op: 'create',
        path: `doctors/${uid}`,
        data: {
          uid,
          firstName: app.firstName ?? '',
          lastName: app.lastName ?? '',
          slug: await uniqueSlug(db, `${app.firstName ?? ''} ${app.lastName ?? ''}`, uid),
          designation: app.designation ?? null,
          qualifications: app.qualifications ?? [],
          specializations: app.specializations ?? [],
          experienceYears: app.experienceYears ?? null,
          registration: app.registration ?? null,
          clinicIds: [],
          treatmentIds: [],
          // Active, but hidden from the public site until the doctor publishes their profile.
          status: true,
          published: false,
          createdAt: SERVER_TIME,
        },
      });
    }
    await db.commit(writes);
  }
  await setClaims(c, uid, { doctor: true });

  c.ctx.waitUntil(
    notify(c.env, {
      uid,
      email: app.email,
      type: 'doctor.approved',
      title: 'Your doctor account is approved',
      body: 'Sign in again to open your doctor workspace, then complete and publish your profile.',
      link: '/doctor',
    }),
  );
  return json({ ok: true, status: 'approved' });
};

/** `POST /admin/doctors/:uid/reject` `{ reason }`: only a pending application. */
export const rejectDoctor: Handler = async (c) => {
  const admin = await requireCaller(c.request, c.env, 'admin');
  const uid = uidParam(c);
  const v = new Validator(await readJson(c.request));
  const reason = v.text('reason', 'Reason', 5, 1000)!;
  v.check();

  const db = new Firestore(c.env);
  const app = (await db.get<Application>(`doctorApplications/${uid}`))?.data;
  if (!app) throw notFound('Application not found.');
  if (app.status === 'rejected') return json({ ok: true, status: 'rejected' });
  if (app.status !== 'pending')
    throw new HttpError(409, 'conflict', 'Only pending applications can be rejected.');

  await db.commit([
    {
      op: 'update',
      path: `doctorApplications/${uid}`,
      data: {
        status: 'rejected',
        reviewNote: reason,
        reviewedBy: admin.uid,
        reviewedAt: SERVER_TIME,
      },
    },
    auditWrite(
      admin,
      'doctor.reject',
      { type: 'application', id: uid, label: fullName(app) },
      { reason },
    ),
  ]);
  c.ctx.waitUntil(
    notify(c.env, {
      uid,
      email: app.email,
      type: 'doctor.rejected',
      title: 'Update on your doctor application',
      body: `Your application was not approved: ${reason}`,
      link: '/doctor/register',
    }),
  );
  return json({ ok: true, status: 'rejected' });
};

/**
 * `POST /admin/doctors/:id/suspend` `{ suspended, reason? }`. `:id` is the doctor
 * document; its auth account is `uid` (legacy documents) or the id itself.
 * Suspending hides the profile, removes the claim and signs the doctor out.
 */
export const suspendDoctor: Handler = async (c) => {
  const admin = await requireCaller(c.request, c.env, 'admin');
  const id = uidParam(c, 'id');
  const body = await readJson(c.request);
  if (typeof body['suspended'] !== 'boolean')
    throw badRequest('Say whether to suspend or reinstate.', { suspended: 'Required.' });
  const suspended = body['suspended'];
  const v = new Validator(body);
  const reason = v.text('reason', 'Reason', 5, 1000, { optional: !suspended });
  v.check();

  const db = new Firestore(c.env);
  const doctor = (await db.get<DoctorDoc>(`doctors/${id}`))?.data;
  if (!doctor) throw notFound('Doctor not found.');
  const uid = doctor.uid ?? id;

  await db.commit([
    { op: 'update', path: `doctors/${id}`, data: { status: !suspended, updatedAt: SERVER_TIME } },
    auditWrite(
      admin,
      suspended ? 'doctor.suspend' : 'doctor.reinstate',
      { type: 'doctor', id, label: fullName(doctor) },
      reason ? { reason } : {},
    ),
  ]);
  // A legacy profile may have no sign-in account yet: nothing to change in Auth then.
  if (UID.test(uid)) {
    try {
      await setClaims(c, uid, { doctor: !suspended }, { revokeSessions: suspended });
    } catch (err) {
      if (!(err instanceof HttpError && err.status === 404)) throw err;
    }
  }
  return json({ ok: true, status: suspended ? 'suspended' : 'active' });
};

/** `GET /admin/users?pageToken=`: sign-in accounts with roles (no clinical data exists here). */
export const listUsers: Handler = async (c) => {
  await requireCaller(c.request, c.env, 'admin');
  const pageToken = c.url.searchParams.get('pageToken') ?? undefined;
  try {
    const page = await new Identity(c.env).listUsers(pageToken, 100);
    return json({
      users: page.users.map((u) => ({
        uid: u.uid,
        email: u.email,
        name: u.name,
        photoUrl: u.photoUrl,
        disabled: u.disabled,
        createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt,
        admin: u.claims['admin'] === true,
        doctor: u.claims['doctor'] === true,
      })),
      nextPageToken: page.nextPageToken ?? null,
    });
  } catch (err) {
    throw identityHttpError(err);
  }
};

/** `POST /admin/users/:uid/admin` `{ grant }`. An admin cannot remove their own access. */
export const setAdmin: Handler = async (c) => {
  const admin = await requireCaller(c.request, c.env, 'admin');
  const uid = uidParam(c);
  const body = await readJson(c.request);
  if (typeof body['grant'] !== 'boolean') throw badRequest('Say whether to grant or revoke.');
  const grant = body['grant'];
  if (!grant && uid === admin.uid)
    throw new HttpError(409, 'conflict', 'You cannot remove your own admin access.');

  const identity = new Identity(c.env);
  const user = await identity.getUser(uid).catch((err) => {
    throw identityHttpError(err);
  });
  if (!user) throw notFound('User not found.');

  await new Firestore(c.env).commit([
    auditWrite(admin, grant ? 'admin.grant' : 'admin.revoke', {
      type: 'user',
      id: uid,
      label: user.email ?? user.name ?? uid,
    }),
  ]);
  await setClaims(c, uid, { admin: grant }, { revokeSessions: !grant });
  return json({ ok: true, admin: grant });
};

async function setClaims(
  c: RouteContext,
  uid: string,
  changes: Record<string, boolean>,
  opts: { revokeSessions?: boolean } = {},
): Promise<void> {
  try {
    await new Identity(c.env).updateClaims(uid, changes, opts);
  } catch (err) {
    throw identityHttpError(err);
  }
}

function identityHttpError(err: unknown): HttpError {
  if (err instanceof HttpError) return err;
  if (err instanceof IdentityError) {
    if (err.status === 404) return notFound(err.message);
    console.error('identity error', err.status, err.message);
    return new HttpError(
      502,
      'identity_unavailable',
      err.status === 403
        ? 'The server is not allowed to change sign-in roles yet (service account needs the Firebase Authentication Admin role).'
        : 'Could not update sign-in roles. Please try again.',
    );
  }
  throw err;
}

/** `first-last`, `-2`, `-3`… if another doctor already uses it. */
async function uniqueSlug(db: Firestore, name: string, uid: string): Promise<string> {
  const base =
    name
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || uid.toLowerCase();
  for (let n = 1; n < 50; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    const taken = await db.query('doctors', { where: [['slug', 'EQUAL', slug]], limit: 1 });
    if (!taken.length) return slug;
  }
  return `${base}-${uid.slice(0, 6).toLowerCase()}`;
}
