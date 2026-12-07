import { Service, inject } from '@angular/core';
import { collection, doc, orderBy, query, where } from 'firebase/firestore/lite';
import { FIRESTORE_LITE } from '../../core/firebase/firebase.providers';
import { readDoc, readList } from '../firestore-lite';
import { Treatment, TreatmentCategory } from '../models';
import { slugOf } from '../slug';

@Service()
export class TreatmentRepository {
  private readonly db = inject(FIRESTORE_LITE);
  private readonly categories = collection(this.db, 'treatment-categories');
  private readonly treatments = collection(this.db, 'treatments');

  listPublishedCategories(): Promise<TreatmentCategory[]> {
    return readList<TreatmentCategory>(
      query(this.categories, where('status', '==', true), orderBy('name')),
    );
  }

  getCategory(id: string): Promise<TreatmentCategory | undefined> {
    return readDoc<TreatmentCategory>(doc(this.categories, id));
  }

  async findCategoryBySlug(slug: string): Promise<TreatmentCategory | undefined> {
    return (await this.listPublishedCategories()).find((c) => slugOf(c) === slug);
  }

  /**
   * Every published treatment, in one query on the deployed `(status, name)` index.
   * The catalogue is small, so callers filter by category in memory.
   */
  listAllPublishedTreatments(): Promise<Treatment[]> {
    return readList<Treatment>(
      query(this.treatments, where('status', '==', true), orderBy('name')),
    );
  }

  async listPublishedTreatments(categoryId: string): Promise<Treatment[]> {
    return (await this.listAllPublishedTreatments()).filter((t) => t.categoryId === categoryId);
  }
}
