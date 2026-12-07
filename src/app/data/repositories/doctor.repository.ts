import { Service, inject } from '@angular/core';
import { collection, doc, orderBy, query, where } from 'firebase/firestore/lite';
import { FIRESTORE_LITE } from '../../core/firebase/firebase.providers';
import { readDoc, readList } from '../firestore-lite';
import { DoctorProfile, LegacyDoctorDoc, doctorSlug, toDoctorProfile } from '../models';

@Service()
export class DoctorRepository {
  private readonly db = inject(FIRESTORE_LITE);
  private readonly col = collection(this.db, 'doctors');

  async listPublished(): Promise<DoctorProfile[]> {
    const raw = await readList<LegacyDoctorDoc>(
      query(this.col, where('status', '==', true), orderBy('firstName')),
    );
    // Approved doctors stay hidden until they publish (`published: false`); legacy
    // profiles have no flag and stay visible.
    return raw.map(toDoctorProfile).filter((d) => d.published !== false);
  }

  async get(id: string): Promise<DoctorProfile | undefined> {
    const raw = await readDoc<LegacyDoctorDoc>(doc(this.col, id));
    return raw ? toDoctorProfile(raw) : undefined;
  }

  /** Doctors are few (one at launch), so slug lookup filters the published list. */
  async findBySlug(slug: string): Promise<DoctorProfile | undefined> {
    return (await this.listPublished()).find((d) => doctorSlug(d) === slug);
  }
}
