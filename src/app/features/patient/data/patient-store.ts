import { Injectable, computed, inject, resource, signal } from '@angular/core';
import { PrakritiResult, prakritiLabel } from '../../../data/engagement/prakriti';
import { WorkerApi } from '../../../core/api/worker-api';
import { AuthStore } from '../../../core/auth/auth.store';
import { Prescription } from '../../../data/clinical/rx';
import { HealthProfile, Report, newestFirst } from '../../../data/clinical/types';
import { Appointment, AppointmentEvent } from '../../../data/booking/types';
import { VisitFeedback } from '../../../data/engagement/feedback';
import { FirestoreData } from '../../../data/firestore-data';
import { Clinic, SiteSettings } from '../../../data/models/catalogue';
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
  /** Label such as "Pitta-Vata": from the quiz (PAT-5) or the doctor. */
  prakriti?: string | null;
  prakritiQuiz?: { vata: number; pitta: number; kapha: number; at?: Date } | null;
  accountUid: string;
  ownerUid: string;
  consentAt?: Date;
}

export interface ClaimCandidate {
  patientId: string;
  name: string;
  doctors: string[];
  visits: number;
  lastVisit: string | null;
}

export const RELATIONS = ['Child', 'Parent', 'Spouse', 'Sibling', 'Grandparent', 'Other'] as const;
export type Relation = (typeof RELATIONS)[number];

export interface FamilyInput {
  name: string;
  relation: Relation;
  dob?: string | null;
  gender?: 'female' | 'male' | 'other' | null;
  phone?: string | null;
}

/** A family member's record (`patients/{id}` with `ownerUid` = this account, no sign-in). */
export interface FamilyMember extends FamilyInput {
  id: string;
  ownerUid: string;
  accountUid: null;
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

  /** " · for Aarav" when a record belongs to a family member, else ''. */
  forLabel(r: { patientId: string; patientName: string }): string {
    if (r.patientId === this.uid()) return '';
    const me = valueOf(this.profile)?.name?.trim().toLowerCase();
    return me && r.patientName?.trim().toLowerCase() === me ? '' : ` · for ${r.patientName}`;
  }

  /** PAT-2: family members this account manages (records without their own sign-in). */
  readonly family = resource({
    params: () => (this.hasProfile() ? this.uid() : undefined),
    loader: async ({ params: uid }) =>
      (await this.data.list<FamilyMember>('patients', { where: [['ownerUid', '==', uid]] }))
        .filter((p) => p.id !== uid && !p.accountUid)
        .sort((a, b) => a.name.localeCompare(b.name)),
  });

  async saveFamily(member: FamilyInput, id?: string): Promise<void> {
    const data = {
      name: member.name.trim(),
      relation: member.relation,
      dob: member.dob || null,
      gender: member.gender || null,
      phone: member.phone?.trim() || null,
    };
    if (id) await this.data.update(`patients/${id}`, data);
    else await this.data.create('patients', { ...data, ownerUid: this.uid(), accountUid: null });
    this.family.reload();
  }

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

  /**
   * Feedback for one visit (PAT-36). A query, not a document read: reading a
   * missing document under these rules is refused rather than empty.
   */
  async feedbackFor(appointmentId: string): Promise<VisitFeedback | undefined> {
    const [row] = await this.data.list<VisitFeedback>('feedback', {
      where: [
        ['patientAccountUid', '==', this.uid()],
        ['appointmentId', '==', appointmentId],
      ],
      limit: 1,
    });
    return row;
  }

  /**
   * Google review link for where the visit happened: the clinic's own, else the
   * site-wide one (online visits). One or two cached public reads.
   */
  async reviewLink(location: string): Promise<string | null> {
    if (location !== 'online') {
      const clinic = await this.data
        .cachedGet<Clinic>(`clinics/${location}`)
        .catch(() => undefined);
      if (clinic?.reviewUrl) return clinic.reviewUrl;
    }
    const site = await this.data.cachedGet<SiteSettings>('settings/site').catch(() => undefined);
    return site?.reviewUrl || null;
  }

  giveFeedback(input: {
    appointmentId: string;
    rating: number;
    text: string;
    publishConsent: boolean;
  }): Promise<{ id: string }> {
    return this.api.post('/feedback', input, { auth: true });
  }

  setFeedbackConsent(id: string, publishConsent: boolean): Promise<unknown> {
    return this.api.post(`/feedback/${id}/consent`, { publishConsent }, { auth: true });
  }

  /** PRD §6.4: walk-in records made with this account's verified email, not yet linked. */
  /** Asked for by the dashboard only, so other pages cost no Worker call. */
  readonly checkClaims = signal(false);
  readonly claims = resource({
    params: () => (this.uid() && this.checkClaims() ? this.uid() : undefined),
    loader: async () =>
      (await this.api.get<{ claims: ClaimCandidate[] }>('/privacy/claims', { auth: true })).claims,
  });

  async claim(patientId: string): Promise<number> {
    const res = await this.api.post<{ linked: number }>(
      `/privacy/claims/${patientId}`,
      {},
      { auth: true },
    );
    this.claims.reload();
    this.appointments.reload();
    return res.linked;
  }

  requestDeactivation(reason: string): Promise<unknown> {
    return this.api.post('/privacy/deactivate', { reason: reason || undefined }, { auth: true });
  }

  /** PAT-7: everything this account can read, as one JSON file (built in the browser). */
  async exportData(): Promise<Record<string, unknown>> {
    const uid = this.uid();
    const [patients, appointments, prescriptions, reports, feedback] = await Promise.all([
      this.data.list('patients', { where: [['ownerUid', '==', uid]] }),
      this.data.list('appointments', { where: [['patientAccountUid', '==', uid]] }),
      this.prescriptions(),
      this.reports(),
      this.data.list('feedback', { where: [['patientAccountUid', '==', uid]] }),
    ]);
    const self = valueOf(this.profile);
    return {
      exportedAt: new Date().toISOString(),
      account: { uid, email: this.auth.user()?.email ?? null },
      patients:
        self && !patients.some((p) => (p as { id: string }).id === self.id)
          ? [self, ...patients]
          : patients,
      appointments,
      prescriptions,
      reports,
      feedback,
      note: 'Report files are not included: open each from Records to download it.',
    };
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

  /** PAT-5: keep the quiz result on the profile; doctors treating the patient see it. */
  async savePrakriti(r: PrakritiResult): Promise<void> {
    await this.data.update(`patients/${this.uid()}`, {
      prakriti: prakritiLabel(r),
      prakritiQuiz: { vata: r.vata, pitta: r.pitta, kapha: r.kapha, at: this.data.now() },
      updatedAt: this.data.now(),
    });
    this.profile.reload();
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
