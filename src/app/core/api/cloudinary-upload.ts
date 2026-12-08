import { WorkerApi } from './worker-api';

/** Upload targets the Worker signs for (see `workers/api/src/routes/cloudinary.ts`). */
export type CloudinaryTarget =
  'clinic' | 'treatment' | 'category' | 'site' | 'doctor-profile' | 'blog' | 'letterhead';

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/**
 * Public image upload: the Worker signs (role-checked folder), the browser posts
 * straight to Cloudinary. Returns the secure URL.
 */
export async function uploadToCloudinary(
  api: WorkerApi,
  file: File,
  target: CloudinaryTarget,
): Promise<string> {
  const sig = await api.post<{
    cloudName: string;
    apiKey: string;
    folder: string;
    timestamp: string;
    signature: string;
  }>('/uploads/cloudinary-signature', { target }, { auth: true });
  const form = new FormData();
  form.append('file', file);
  form.append('api_key', sig.apiKey);
  form.append('folder', sig.folder);
  form.append('timestamp', sig.timestamp);
  form.append('signature', sig.signature);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`, {
    method: 'POST',
    body: form,
  });
  const body = (await res.json().catch(() => ({}))) as {
    secure_url?: string;
    error?: { message?: string };
  };
  if (!res.ok || !body.secure_url) throw new Error(body.error?.message ?? 'Upload failed.');
  return body.secure_url;
}
