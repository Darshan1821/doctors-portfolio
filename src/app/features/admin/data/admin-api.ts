import { Service, inject } from '@angular/core';
import { WorkerApi } from '../../../core/api/worker-api';
import { AdminUser } from './admin-models';

/** Role-changing admin actions: these go through the Worker, which sets claims and audits. */
@Service()
export class AdminApi {
  private readonly api = inject(WorkerApi);

  approveDoctor(uid: string): Promise<{ ok: true }> {
    return this.api.post(`/admin/doctors/${encodeURIComponent(uid)}/approve`, {}, { auth: true });
  }

  rejectDoctor(uid: string, reason: string): Promise<{ ok: true }> {
    return this.api.post(
      `/admin/doctors/${encodeURIComponent(uid)}/reject`,
      { reason },
      { auth: true },
    );
  }

  setDoctorSuspended(id: string, suspended: boolean, reason?: string): Promise<{ ok: true }> {
    return this.api.post(
      `/admin/doctors/${encodeURIComponent(id)}/suspend`,
      { suspended, reason },
      { auth: true },
    );
  }

  /** Opens a doctor's uploaded certificate in a new tab. */
  async openCertificate(fileId: string): Promise<void> {
    const tab = window.open('', '_blank');
    try {
      const blob = await this.api.blob(`/files/${encodeURIComponent(fileId)}`);
      const url = URL.createObjectURL(blob);
      if (tab) tab.location.href = url;
      else window.location.assign(url);
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      tab?.close();
      throw err;
    }
  }

  listUsers(pageToken?: string): Promise<{ users: AdminUser[]; nextPageToken: string | null }> {
    const q = pageToken ? `?pageToken=${encodeURIComponent(pageToken)}` : '';
    return this.api.get(`/admin/users${q}`, { auth: true });
  }

  setAdmin(uid: string, grant: boolean): Promise<{ ok: true }> {
    return this.api.post(
      `/admin/users/${encodeURIComponent(uid)}/admin`,
      { grant },
      { auth: true },
    );
  }

  /** Signed Cloudinary upload for catalogue images (clinic, treatment, category, site). */
  async uploadImage(
    file: File,
    target: 'clinic' | 'treatment' | 'category' | 'site',
  ): Promise<string> {
    const sig = await this.api.post<{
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
}
