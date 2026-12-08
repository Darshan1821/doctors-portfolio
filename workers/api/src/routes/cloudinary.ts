import { requireCaller } from '../auth';
import { HttpError, badRequest, forbidden, json, readJson } from '../http';
import type { Handler } from '../router';

/**
 * `POST /uploads/cloudinary-signature` (doctor/admin). Returns a signed upload
 * request so the browser uploads straight to Cloudinary without an unsigned preset.
 * Folders are fixed per role: admins manage the catalogue, doctors their own images.
 */
export const cloudinarySignature: Handler = async (c) => {
  const caller = await requireCaller(c.request, c.env);
  if (!caller.admin && !caller.doctor) throw forbidden();
  const {
    CLOUDINARY_CLOUD_NAME: cloudName,
    CLOUDINARY_API_KEY: apiKey,
    CLOUDINARY_API_SECRET: secret,
  } = c.env;
  if (!cloudName || !apiKey || !secret)
    throw new HttpError(503, 'unavailable', 'Image uploads are not set up yet.');

  const body = await readJson(c.request);
  const target = body['target'];
  const folder = folderFor(target, caller.uid, caller.admin, caller.doctor);
  if (!folder) throw badRequest('Unknown upload target.', { target: 'Not allowed for your role.' });

  const params: Record<string, string> = {
    folder,
    timestamp: String(Math.floor(Date.now() / 1000)),
  };
  return json({ cloudName, apiKey, ...params, signature: await signCloudinary(params, secret) });
};

const ADMIN_FOLDERS: Record<string, string> = {
  clinic: 'clinics',
  treatment: 'treatments',
  category: 'treatment-categories',
  site: 'site',
};

export function folderFor(
  target: unknown,
  uid: string,
  admin: boolean,
  doctor: boolean,
): string | null {
  if (typeof target !== 'string') return null;
  if (admin && ADMIN_FOLDERS[target]) return ADMIN_FOLDERS[target];
  if ((doctor || admin) && target === 'doctor-profile') return `doctors/${uid}`;
  if ((doctor || admin) && target === 'blog') return `blogs/${uid}`;
  // Prescription letterhead: logo, signature and stamp (printed on every prescription).
  if (doctor && target === 'letterhead') return `letterheads/${uid}`;
  return null;
}

/** Cloudinary signature: SHA-1 hex of the sorted `k=v&…` string followed by the API secret. */
export async function signCloudinary(
  params: Record<string, string>,
  secret: string,
): Promise<string> {
  const payload = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(payload + secret));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
