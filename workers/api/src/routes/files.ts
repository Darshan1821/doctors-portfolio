import { viewerUid } from '../../../../src/app/data/clinical/types';
import { requireCaller, type Caller } from '../auth';
import { Firestore, type FsWrite } from '../firestore/client';
import { notify } from '../notify';
import { SERVER_TIME } from '../firestore/values';
import { HttpError, badRequest, forbidden, json, notFound } from '../http';
import type { Handler } from '../router';
import { fileStore } from '../storage/file-store';

/**
 * Private files (ADR-007: the clinic's Google Drive). Uploads pass through the
 * Worker (≤ 10 MB); metadata lives in `files/{id}` (Worker-only, no client access
 * by rules). Every download re-checks access.
 */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** `payment`: a patient's UPI screenshot, readable by them and the appointment's doctor. */
export type FilePurpose = 'certificate' | 'report' | 'payment';

export interface FileMeta {
  /** Storage reference (Drive file id). */
  storageRef: string;
  purpose: FilePurpose;
  ownerUid: string;
  patientId: string | null;
  appointmentId?: string | null;
  name: string;
  type: string;
  size: number;
}

const ALLOWED_TYPES: Record<string, (b: Uint8Array) => boolean> = {
  'application/pdf': (b) => ascii(b, 0, 5) === '%PDF-',
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b[0] === 0x89 && ascii(b, 1, 4) === 'PNG',
  'image/webp': (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP',
};

/**
 * `POST /files?purpose=certificate|report|payment[&patientId=][&appointmentId=][&title=]`
 * with the raw file as body. A report also gets a `reports/{id}` record (same id)
 * in the same commit, so it shows on the patient's chart and records (DOC-26, PAT-6).
 */
export const uploadFile: Handler = async (c) => {
  const caller = await requireCaller(c.request, c.env);
  const purpose = c.url.searchParams.get('purpose');
  if (purpose !== 'certificate' && purpose !== 'report' && purpose !== 'payment')
    throw badRequest('Unknown file purpose.');
  const patientId = c.url.searchParams.get('patientId');
  const appointmentId = c.url.searchParams.get('appointmentId');
  const db = new Firestore(c.env);

  if (purpose === 'payment') {
    if (!appointmentId || !/^[A-Za-z0-9_-]{1,128}$/.test(appointmentId))
      throw badRequest('appointmentId is required.');
    const appt = (await db.get(`appointments/${appointmentId}`))?.data;
    if (!appt || appt['patientAccountUid'] !== caller.uid) throw forbidden();
  }

  let report: Record<string, unknown> | null = null;
  if (purpose === 'report') {
    if (!patientId || !/^[A-Za-z0-9_-]{1,128}$/.test(patientId))
      throw badRequest('patientId is required.');
    const access = await patientAccess(db, caller, patientId);
    if (!access) throw forbidden();
    if (appointmentId) {
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(appointmentId)) throw badRequest('Unknown appointment.');
      const appt = (await db.get(`appointments/${appointmentId}`))?.data;
      if (
        !appt ||
        appt['patientId'] !== patientId ||
        (access.role === 'doctor' && appt['doctorUid'] !== caller.uid)
      )
        throw badRequest("That appointment is not this patient's.");
    }
    const title = (c.url.searchParams.get('title') ?? '').trim().slice(0, 100);
    report = {
      patientId,
      patientAccountUid: viewerUid(access.patient as Parameters<typeof viewerUid>[0]),
      appointmentId: appointmentId ?? null,
      title: title || null,
      uploadedBy: access.role,
      uploadedByUid: caller.uid,
    };
  }

  const type = (c.request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  const sniff =
    purpose === 'payment' && type === 'application/pdf' ? undefined : ALLOWED_TYPES[type];
  if (!sniff)
    throw new HttpError(415, 'unsupported_media_type', 'Upload a PDF, JPEG, PNG or WebP file.');
  const declared = Number(c.request.headers.get('content-length') ?? 0);
  if (declared > MAX_FILE_BYTES)
    throw new HttpError(413, 'too_large', 'Files must be 10 MB or smaller.');

  const bytes = new Uint8Array(await c.request.arrayBuffer());
  if (bytes.byteLength === 0) throw badRequest('The file is empty.');
  if (bytes.byteLength > MAX_FILE_BYTES)
    throw new HttpError(413, 'too_large', 'Files must be 10 MB or smaller.');
  if (!sniff(bytes))
    throw new HttpError(415, 'unsupported_media_type', 'The file content does not match its type.');

  const id = crypto.randomUUID();
  const name = safeName(c.request.headers.get('x-file-name'), type);
  const store = fileStore(c.env);
  const storageRef = await store.put({ name, type, bytes, appId: id });
  const writes: FsWrite[] = [
    {
      op: 'create',
      path: `files/${id}`,
      data: {
        storageRef,
        purpose,
        ownerUid: caller.uid,
        patientId: patientId ?? null,
        appointmentId:
          purpose === 'report'
            ? (appointmentId ?? null)
            : purpose === 'payment'
              ? appointmentId
              : null,
        name,
        type,
        size: bytes.byteLength,
        createdAt: SERVER_TIME,
      },
    },
  ];
  if (report)
    writes.push({
      op: 'create',
      path: `reports/${id}`,
      data: { ...report, fileId: id, name, type, size: bytes.byteLength, createdAt: SERVER_TIME },
    });
  try {
    await db.commit(writes);
  } catch (err) {
    await store.delete(storageRef).catch(() => undefined);
    throw err;
  }
  if (report?.['uploadedBy'] === 'doctor' && report['patientAccountUid'])
    c.ctx.waitUntil(
      notify(c.env, {
        uid: report['patientAccountUid'] as string,
        type: 'report.added',
        title: 'New report from your doctor',
        body: (report['title'] as string | null) ?? name,
        link: '/patient/records',
      }),
    );
  return json({ id, name, type, size: bytes.byteLength }, 201);
};

/** `GET /files/:id` streams the file to an authorised caller, never cached. */
export const downloadFile: Handler = async (c) => {
  const caller = await requireCaller(c.request, c.env);
  if (!/^[0-9a-f-]{36}$/.test(c.params['id'])) throw notFound();
  const db = new Firestore(c.env);
  const meta = (await db.get<FileMeta>(`files/${c.params['id']}`))?.data;
  if (!meta) throw notFound();
  if (!(await canRead(db, caller, meta))) throw notFound(); // don't reveal existence

  const body = await fileStore(c.env).get(meta.storageRef);
  if (!body) throw notFound();
  return new Response(body, {
    headers: {
      'content-type': meta.type,
      'content-length': String(meta.size),
      'content-disposition': `inline; filename="${meta.name.replace(/"/g, '')}"`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
      'content-security-policy':
        "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
};

export async function canRead(db: Firestore, caller: Caller, meta: FileMeta): Promise<boolean> {
  if (meta.ownerUid === caller.uid) return true;
  if (meta.purpose === 'certificate') return caller.admin; // admin reviews doctor applications
  if (meta.purpose === 'payment') {
    if (!caller.doctor || !meta.appointmentId) return false;
    const appt = (await db.get(`appointments/${meta.appointmentId}`))?.data;
    return appt?.['doctorUid'] === caller.uid;
  }
  // Reports: never admin (PRD §4), only the patient account/guardian or a care-linked doctor.
  return !!meta.patientId && (await canAccessPatient(db, caller, meta.patientId));
}

/** Patient account holder, family owner, or a doctor with a care link (PRD §4). */
export async function canAccessPatient(
  db: Firestore,
  caller: Caller,
  patientId: string,
): Promise<boolean> {
  return !!(await patientAccess(db, caller, patientId));
}

/** Who the caller is to this patient, with the patient record; null when unrelated. */
async function patientAccess(
  db: Firestore,
  caller: Caller,
  patientId: string,
): Promise<{ role: 'patient' | 'doctor'; patient: Record<string, unknown> } | null> {
  const patient = (await db.get(`patients/${patientId}`))?.data;
  if (!patient) return null;
  if (patient['accountUid'] === caller.uid || patient['ownerUid'] === caller.uid)
    return { role: 'patient', patient };
  if (caller.doctor && (await db.get(`careLinks/${caller.uid}_${patientId}`)))
    return { role: 'doctor', patient };
  return null;
}

function safeName(raw: string | null, type: string): string {
  let name = '';
  try {
    name = decodeURIComponent(raw ?? '');
  } catch {
    name = '';
  }
  name = name
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .trim()
    .slice(0, 120);
  return name || `file.${type.split('/')[1]}`;
}

function ascii(b: Uint8Array, from: number, to: number): string {
  return String.fromCharCode(...b.slice(from, to));
}
