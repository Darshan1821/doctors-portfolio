import { valueOf } from '../../../shared/resource-value';
import { Injectable, computed, inject, resource } from '@angular/core';
import { AuthStore } from '../../../core/auth/auth.store';
import { FirestoreData } from '../../../data/firestore-data';
import { DoctorProfile, LegacyDoctorDoc, toDoctorProfile } from '../../../data/models';

type RawDoctor = LegacyDoctorDoc & Partial<DoctorProfile>;

/**
 * The signed-in doctor's own records. The profile is `doctors/{uid}` for doctors
 * approved in-app, or the legacy profile whose `uid` field links it to them;
 * every sub-collection hangs off whichever id that is.
 */
@Injectable()
export class DoctorWorkspace {
  private readonly data = inject(FirestoreData);
  private readonly auth = inject(AuthStore);

  readonly uid = computed(() => this.auth.user()?.uid ?? '');

  readonly profile = resource({
    params: () => this.uid() || undefined,
    loader: async ({ params: uid }) => {
      // Both kinds carry `uid` (the Worker sets it on approval), so one query finds
      // either in a single read; the direct get covers any profile missing the field.
      const raw =
        (
          await this.data.list<RawDoctor>('doctors', { where: [['uid', '==', uid]], limit: 1 })
        )[0] ?? (await this.data.get<RawDoctor>(`doctors/${uid}`));
      return raw ? toDoctorProfile(raw) : null;
    },
  });

  /** Document id of the profile (not always the uid). */
  readonly id = computed(() => valueOf(this.profile)?.id ?? '');

  path(sub = ''): string {
    const id = this.id();
    if (!id) throw new Error('Doctor profile not loaded.');
    return sub ? `doctors/${id}/${sub}` : `doctors/${id}`;
  }

  /** Profile fields only (rules refuse anything else). `null` clears a field. */
  async updateProfile(changes: Record<string, unknown>): Promise<void> {
    await this.data.update(this.path(), changes);
    this.profile.reload();
  }
}
