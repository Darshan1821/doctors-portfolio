import { Injectable, computed, inject, resource } from '@angular/core';
import { WorkerApi } from '../../../core/api/worker-api';
import { AuthStore } from '../../../core/auth/auth.store';
import { Prescription } from '../../../data/clinical/rx';
import { HealthProfile, Report, newestFirst } from '../../../data/clinical/types';
import { Appointment, AppointmentEvent } from '../../../data/booking/types';
import { FirestoreData } from '../../../data/firestore-data';
import { valueOf } from '../../../shared/resource-value';

/** `patients/{uid}`: the signed-in patient's own record (PAT-1). */
export interface PatientProfile {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  dob?: string | null;
  gender?: 'female' | 'male' | 'other' | null;
  city?: string | null;
  healthProfile?: HealthProfile | null;
  accountUid: string;
  ownerUid: string;
  consentAt?: Date;
}

/**
 * The patient area's data: their profile and their appointments. Appointments
 * change on the Worker, so they are read fresh (no session cache); every
 * booking action reloads them.
 */
@Injectable()
export class PatientStore {
  private readonly auth = inject(AuthStore);
  private readonly data = inject(FirestoreData);
  private readonly api = inject(WorkerApi);

  readonly uid = computed(() => this.auth.user()?.uid ?? '');

  readonly profile = resource({
    params: () => this.uid() || undefined,
    // Rules only allow reading a record that names you, so a profile that does not
    // exist yet comes back as permission-denied rather than empty.
    loader: ({ params: uid }) =>
      this.data.get<PatientProfile>(`patients/${uid}`).catch((err: unknown) => {
        if ((err as { code?: string }).code === 'permission-denied') return undefined;
        throw err;
      }),
  });
  readonly hasProfile = computed(() => !!valueOf(this.profile));

  readonly appointments = resource({
    params: () => this.uid() || undefined,
    loader: ({ params: uid }) =>
      this.data.list<Appointment>('appointments', {
        where: [['patientAccountUid', '==', uid]],
        limit: 200,
      }),
  });

  appointment(id: string): Promise<Appointment | undefined> {
    return this.data.get<Appointment>(`appointments/${id}`);
  }

  async events(id: string): Promise<AppointmentEvent[]> {
    const list = await this.data.list<AppointmentEvent>(`appointments/${id}/events`);
    return list.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  }

  /** Issued prescriptions (PAT-31), newest first. Drafts are never readable by patients. */
  async prescriptions(): Promise<Prescription[]> {
    const rows = await this.data.list<Prescription>('prescriptions', {
      where: [
        ['patientAccountUid', '==', this.uid()],
        ['status', '==', 'final'],
      ],
    });
    return rows.sort((a, b) => b.date.localeCompare(a.date) || (b.version ?? 1) - (a.version ?? 1));
  }

  prescription(id: string): Promise<Prescription | undefined> {
    return this.data.get<Prescription>(`prescriptions/${id}`);
  }

  /** The current prescription issued for a visit, if any (one small query). */
  async prescriptionFor(appointmentId: string): Promise<Prescription | undefined> {
    const rows = await this.data.list<Prescription>('prescriptions', {
      where: [
        ['patientAccountUid', '==', this.uid()],
        ['status', '==', 'final'],
        ['appointmentId', '==', appointmentId],
      ],
    });
    return rows.find((r) => !r.supersededBy);
  }

  /** Reports from doctors and the patient's own uploads (PAT-6, PAT-33). */
  async reports(): Promise<Report[]> {
    return newestFirst(
      await this.data.list<Report>('reports', { where: [['patientAccountUid', '==', this.uid()]] }),
    );
  }

  report(id: string): Promise<Report | undefined> {
    return this.data.get<Report>(`reports/${id}`);
  }

  /** Stored privately in the clinic Drive; the doctors treating the patient can see it. */
  uploadReport(file: File, title: string): Promise<{ id: string }> {
    const q = new URLSearchParams({ purpose: 'report', patientId: this.uid(), title });
    return this.api.upload(`/files?${q}`, file);
  }

  openFile(fileId: string): Promise<Blob> {
    return this.api.blob(`/files/${fileId}`);
  }

  /** Creates or updates the profile; `patients/{uid}` and the account basics stay in step. */
  async saveProfile(p: Omit<PatientProfile, 'id' | 'accountUid' | 'ownerUid' | 'consentAt'>) {
    const uid = this.uid();
    const existing = valueOf(this.profile);
    const fields = {
      name: p.name,
      phone: p.phone,
      email: p.email ?? this.auth.user()?.email ?? null,
      dob: p.dob ?? null,
      gender: p.gender ?? null,
      city: p.city ?? null,
      ...(p.healthProfile !== undefined ? { healthProfile: p.healthProfile } : {}),
    };
    if (existing)
      await this.data.update(`patients/${uid}`, { ...fields, updatedAt: this.data.now() });
    else
      await this.data.set(`patients/${uid}`, {
        ...fields,
        accountUid: uid,
        ownerUid: uid,
        consentAt: this.data.now(),
        createdAt: this.data.now(),
      });
    await this.data.merge(`users/${uid}`, { name: p.name, phone: p.phone });
    this.profile.reload();
  }
}
