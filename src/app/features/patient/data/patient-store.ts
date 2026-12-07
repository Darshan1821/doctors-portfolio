import { Injectable, computed, inject, resource } from '@angular/core';
import { AuthStore } from '../../../core/auth/auth.store';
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
