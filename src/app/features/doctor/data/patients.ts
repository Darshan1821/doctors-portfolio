import { Injectable, inject } from '@angular/core';
import { WorkerApi } from '../../../core/api/worker-api';
import { Appointment } from '../../../data/booking/types';
import {
  CareLink,
  ClinicalNote,
  PatientRecord,
  Report,
  newestFirst,
} from '../../../data/clinical/types';
import { FirestoreData } from '../../../data/firestore-data';
import { DoctorWorkspace } from './workspace';

/**
 * The doctor's patients (DOC-20/21/26/27). Rules let a doctor read a patient's
 * records only through a care link, so every query is scoped to the doctor or to
 * one linked patient. Each list is one equality query (no composite index).
 */
@Injectable()
export class DoctorPatients {
  private readonly data = inject(FirestoreData);
  private readonly ws = inject(DoctorWorkspace);
  private readonly api = inject(WorkerApi);

  /** Everyone the doctor has booked, most recent first (one read per patient). */
  async list(): Promise<CareLink[]> {
    const uid = this.ws.uid();
    if (!uid) return [];
    const rows = await this.data.list<CareLink>('careLinks', {
      where: [['doctorUid', '==', uid]],
    });
    return rows.sort((a, b) => (b.lastBookedDate ?? '').localeCompare(a.lastBookedDate ?? ''));
  }

  patient(id: string): Promise<PatientRecord | undefined> {
    return this.data.get<PatientRecord>(`patients/${id}`);
  }

  /** This doctor's appointments with the patient, newest first. */
  async appointments(patientId: string): Promise<Appointment[]> {
    const rows = await this.data.list<Appointment>('appointments', {
      where: [
        ['doctorUid', '==', this.ws.uid()],
        ['patientId', '==', patientId],
      ],
    });
    return rows.sort((a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime());
  }

  /** All reports for the patient (from any treating doctor, or the patient). */
  async reports(patientId: string): Promise<Report[]> {
    return newestFirst(
      await this.data.list<Report>('reports', { where: [['patientId', '==', patientId]] }),
    );
  }

  async notes(patientId: string): Promise<ClinicalNote[]> {
    return newestFirst(
      await this.data.list<ClinicalNote>('clinicalNotes', {
        where: [
          ['doctorUid', '==', this.ws.uid()],
          ['patientId', '==', patientId],
        ],
      }),
    );
  }

  addNote(patientId: string, text: string): Promise<string> {
    return this.data.create('clinicalNotes', {
      doctorUid: this.ws.uid(),
      patientId,
      text,
      updatedAt: this.data.now(),
    });
  }

  editNote(id: string, text: string): Promise<void> {
    return this.data.update(`clinicalNotes/${id}`, { text, updatedAt: this.data.now() });
  }

  /** Stored in the clinic Drive; the patient is told. */
  uploadReport(
    patientId: string,
    file: File,
    title: string,
    appointmentId?: string,
  ): Promise<{ id: string }> {
    const q = new URLSearchParams({ purpose: 'report', patientId, title });
    if (appointmentId) q.set('appointmentId', appointmentId);
    return this.api.upload(`/files?${q}`, file);
  }

  openFile(fileId: string): Promise<Blob> {
    return this.api.blob(`/files/${fileId}`);
  }
}
