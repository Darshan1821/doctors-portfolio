import { uploadToCloudinary } from '../../../core/api/cloudinary-upload';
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
  uploadImage(file: File, target: 'clinic' | 'treatment' | 'category' | 'site'): Promise<string> {
    return uploadToCloudinary(this.api, file, target);
  }
}
