import { Service, inject } from '@angular/core';
import { collection, doc, orderBy, query, where } from 'firebase/firestore/lite';
import { FIRESTORE_LITE } from '../../core/firebase/firebase.providers';
import { readDoc, readList } from '../firestore-lite';
import { Clinic } from '../models';

@Service()
export class ClinicRepository {
  private readonly db = inject(FIRESTORE_LITE);
  private readonly col = collection(this.db, 'clinics');

  /** Public: active clinics only (must match the `status == true` rule). */
  listPublished(): Promise<Clinic[]> {
    return readList<Clinic>(query(this.col, where('status', '==', true), orderBy('name')));
  }

  /** Admin: all clinics. */
  listAll(): Promise<Clinic[]> {
    return readList<Clinic>(query(this.col, orderBy('name')));
  }

  get(id: string): Promise<Clinic | undefined> {
    return readDoc<Clinic>(doc(this.col, id));
  }
}
