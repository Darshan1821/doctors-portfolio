import { Injectable, inject } from '@angular/core';
import { WorkerApi } from '../../../core/api/worker-api';
import { Appointment, NEEDS_DOCTOR } from '../../../data/booking/types';
import { FirestoreData } from '../../../data/firestore-data';
import { DoctorWorkspace } from './workspace';

/** Firestore allows up to 30 values in an `in` filter. */
const IN_LIMIT = 30;

/**
 * The doctor's appointments. Every query is `doctorUid ==` plus one more equality
 * (`date in` / `status in`), which Firestore serves from single-field indexes, so
 * no composite index needs deploying. Changes go through `BookingApi` (the Worker).
 */
@Injectable()
export class DoctorBookings {
  private readonly data = inject(FirestoreData);
  private readonly ws = inject(DoctorWorkspace);
  readonly api = inject(WorkerApi);

  /** Appointments on the given days (any status), soonest first. */
  async onDays(dates: string[]): Promise<Appointment[]> {
    const uid = this.ws.uid();
    if (!uid || !dates.length) return [];
    const chunks: string[][] = [];
    for (let i = 0; i < dates.length; i += IN_LIMIT) chunks.push(dates.slice(i, i + IN_LIMIT));
    const rows = (
      await Promise.all(
        chunks.map((c) =>
          this.data.list<Appointment>('appointments', {
            where: [
              ['doctorUid', '==', uid],
              ['date', 'in', c],
            ],
          }),
        ),
      )
    ).flat();
    return rows.sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
  }

  /** Waiting on the doctor: new requests, payments to verify, reschedule requests. */
  async needingAction(): Promise<Appointment[]> {
    const uid = this.ws.uid();
    if (!uid) return [];
    const rows = await this.data.list<Appointment>('appointments', {
      where: [
        ['doctorUid', '==', uid],
        ['status', 'in', NEEDS_DOCTOR],
      ],
    });
    return rows.sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
  }

  /** Paid bookings whose refund the doctor still owes. */
  async refundsDue(): Promise<Appointment[]> {
    const uid = this.ws.uid();
    if (!uid) return [];
    return this.data.list<Appointment>('appointments', {
      where: [
        ['doctorUid', '==', uid],
        ['refund.status', '==', 'pending'],
      ],
    });
  }

  get(id: string): Promise<Appointment | undefined> {
    return this.data.get<Appointment>(`appointments/${id}`);
  }
}
