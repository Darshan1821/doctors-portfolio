import { Injectable, inject } from '@angular/core';
import { WorkerApi } from '../../../core/api/worker-api';
import { Appointment } from '../../../data/booking/types';
import {
  FormularyItem,
  LetterheadSource,
  Prescription,
  RxContent,
  RxMedicine,
  RxProtocol,
  RxTemplate,
  cleanContent,
  defaultTemplate,
  emptyContent,
  normaliseTemplate,
} from '../../../data/clinical/rx';
import { PatientRecord, ageSex } from '../../../data/clinical/types';
import { FirestoreData } from '../../../data/firestore-data';
import { Clinic } from '../../../data/models';
import { valueOf } from '../../../shared/resource-value';
import { todayIst } from '../../../shared/time/ist';
import { doctorName } from '../../../shared/ui/format';
import { DoctorWorkspace } from './workspace';

/**
 * Prescriptions (DOC-22…25). The doctor writes drafts directly (rules: own, draft,
 * care-linked patient); issuing goes through the Worker, which freezes the draft,
 * snapshots the letterhead and issues the verify code.
 */
@Injectable()
export class DoctorPrescriptions {
  private readonly data = inject(FirestoreData);
  private readonly ws = inject(DoctorWorkspace);
  private readonly api = inject(WorkerApi);

  get(id: string): Promise<Prescription | undefined> {
    return this.data.get<Prescription>(`prescriptions/${id}`);
  }

  /** This doctor's prescriptions for the patient, newest first. */
  async forPatient(patientId: string): Promise<Prescription[]> {
    const rows = await this.data.list<Prescription>('prescriptions', {
      where: [
        ['doctorUid', '==', this.ws.uid()],
        ['patientId', '==', patientId],
      ],
    });
    return rows.sort((a, b) => b.date.localeCompare(a.date) || (b.version ?? 1) - (a.version ?? 1));
  }

  /** This doctor's prescriptions dated on the given days (DOC-42); `date in` chunks of 30. */
  async onDays(dates: string[]): Promise<Prescription[]> {
    const uid = this.ws.uid();
    if (!uid || !dates.length) return [];
    const chunks: string[][] = [];
    for (let i = 0; i < dates.length; i += 30) chunks.push(dates.slice(i, i + 30));
    const rows = await Promise.all(
      chunks.map((c) =>
        this.data.list<Prescription>('prescriptions', {
          where: [
            ['doctorUid', '==', uid],
            ['date', 'in', c],
          ],
        }),
      ),
    );
    return rows.flat();
  }

  /** New draft for a visit (or for the patient without one); returns its id. */
  async createDraft(
    patient: Pick<PatientRecord, 'id' | 'name' | 'accountUid'> &
      Partial<Pick<PatientRecord, 'dob' | 'gender'>>,
    visit?: Pick<Appointment, 'id' | 'location' | 'locationName'> | null,
    content: RxContent = emptyContent(),
  ): Promise<string> {
    const profile = valueOf(this.ws.profile);
    const location = visit?.location ?? profile?.clinicIds?.[0] ?? 'online';
    const clinics = await this.data.cachedList<Clinic>('clinics');
    return this.data.create('prescriptions', {
      status: 'draft',
      doctorUid: this.ws.uid(),
      doctorId: this.ws.id(),
      doctorName: profile ? doctorName(profile) : 'Doctor',
      patientId: patient.id,
      patientAccountUid: patient.accountUid ?? null,
      patientName: patient.name,
      patientAgeSex: ageSex(patient),
      appointmentId: visit?.id ?? null,
      location,
      locationName:
        visit?.locationName ??
        (location === 'online'
          ? 'Online consultation'
          : (clinics.find((c) => c.id === location)?.name ?? 'Clinic')),
      date: todayIst(),
      content,
      version: 1,
      supersedes: null,
      updatedAt: this.data.now(),
    });
  }

  /** The open draft for this visit, or a new one (so a second click doesn't duplicate). */
  async draftForVisit(a: Appointment): Promise<string> {
    const open = (await this.forPatient(a.patientId)).find(
      (x) => x.status === 'draft' && x.appointmentId === a.id,
    );
    if (open) return open.id;
    // PAT-4: start from what the patient told us when booking.
    const content = emptyContent();
    const duration = a.intake?.duration?.trim();
    if (a.note?.trim())
      content.complaints = [{ complaint: a.note.trim(), ...(duration ? { duration } : {}) }];
    return this.createDraft(
      { id: a.patientId, name: a.patientName, accountUid: a.patientAccountUid },
      a,
      content,
    );
  }

  /** A new draft that will replace an issued prescription once issued. */
  amend(rx: Prescription): Promise<string> {
    return this.data.create('prescriptions', {
      status: 'draft',
      doctorUid: rx.doctorUid,
      doctorId: rx.doctorId,
      doctorName: rx.doctorName,
      patientId: rx.patientId,
      patientAccountUid: rx.patientAccountUid,
      patientName: rx.patientName,
      patientAgeSex: rx.patientAgeSex ?? '',
      appointmentId: rx.appointmentId,
      location: rx.location,
      locationName: rx.locationName,
      date: todayIst(),
      content: rx.content,
      version: (rx.version ?? 1) + 1,
      supersedes: rx.id,
      updatedAt: this.data.now(),
    });
  }

  saveDraft(
    id: string,
    patch: Partial<Pick<Prescription, 'content' | 'location' | 'locationName'>>,
  ) {
    return this.data.update(`prescriptions/${id}`, {
      ...patch,
      ...(patch.content ? { content: cleanContent(patch.content) } : {}),
      updatedAt: this.data.now(),
    });
  }

  finalize(id: string): Promise<{ id: string; verifyCode: string; version: number }> {
    return this.api.post(`/rx/${id}/finalize`, {}, { auth: true });
  }

  // ------------------------------------------------------------ formulary & protocols

  medicines(): Promise<FormularyItem[]> {
    return this.data.cachedList<FormularyItem>(`medicines/${this.ws.uid()}/items`);
  }

  saveMedicine(m: RxMedicine, id?: string): Promise<unknown> {
    const path = `medicines/${this.ws.uid()}/items`;
    const body = { ...m, name: m.name.trim() } as Record<string, unknown>;
    return id ? this.data.set(`${path}/${id}`, body) : this.data.create(path, body);
  }

  removeMedicine(id: string): Promise<void> {
    return this.data.remove(`medicines/${this.ws.uid()}/items/${id}`);
  }

  /** Adds medicines the doctor has not saved before, with the dosing used this time. */
  async learnMedicines(used: RxMedicine[]): Promise<number> {
    const known = new Set((await this.medicines()).map((m) => m.name.trim().toLowerCase()));
    const fresh = used.filter((m) => m.name.trim() && !known.has(m.name.trim().toLowerCase()));
    await Promise.all(fresh.map((m) => this.saveMedicine({ ...m, notes: '' })));
    return fresh.length;
  }

  protocols(): Promise<RxProtocol[]> {
    return this.data.cachedList<RxProtocol>(`protocols/${this.ws.uid()}/items`);
  }

  saveProtocol(p: Omit<RxProtocol, 'id'>, id?: string): Promise<unknown> {
    const path = `protocols/${this.ws.uid()}/items`;
    const body = p as unknown as Record<string, unknown>;
    return id ? this.data.set(`${path}/${id}`, body) : this.data.create(path, body);
  }

  removeProtocol(id: string): Promise<void> {
    return this.data.remove(`protocols/${this.ws.uid()}/items/${id}`);
  }

  // ------------------------------------------------------------ templates

  /** The saved template for a place, or the default built from profile and clinic. */
  async template(location: string): Promise<{ template: RxTemplate; saved: boolean }> {
    const profile = valueOf(this.ws.profile);
    const [saved, clinics] = await Promise.all([
      this.data.get<RxTemplate>(`prescriptionTemplates/${this.ws.uid()}_${location}`),
      this.data.cachedList<Clinic>('clinics'),
    ]);
    const base = defaultTemplate({
      doctor: (profile ?? {}) as LetterheadSource['doctor'],
      clinic: location === 'online' ? null : (clinics.find((c) => c.id === location) ?? null),
    });
    return { template: normaliseTemplate(saved, base), saved: !!saved };
  }

  /** Saves a new version; issued prescriptions keep the copy they were printed with. */
  async saveTemplate(location: string, t: RxTemplate): Promise<number> {
    const version = (t.version ?? 0) + 1;
    await this.data.set(`prescriptionTemplates/${this.ws.uid()}_${location}`, {
      ...(t as unknown as Record<string, unknown>),
      version,
    });
    return version;
  }
}
