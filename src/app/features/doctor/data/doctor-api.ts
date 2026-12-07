import { Service, inject } from '@angular/core';
import { WorkerApi } from '../../../core/api/worker-api';
import { ApplicationInput } from './doctor-models';

export const CERTIFICATE_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
export const MAX_CERTIFICATE_BYTES = 10 * 1024 * 1024;

/** Worker calls for the doctor area. */
@Service()
export class DoctorApi {
  private readonly api = inject(WorkerApi);

  /** Stored privately in the clinic Drive; only admins can open it. */
  uploadCertificate(file: File): Promise<{ id: string; name: string }> {
    return this.api.upload('/files?purpose=certificate', file);
  }

  submitApplication(body: ApplicationInput): Promise<{ ok: true }> {
    return this.api.post('/doctor/application', body, { auth: true });
  }
}
