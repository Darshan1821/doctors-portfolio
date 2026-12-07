import { Service, inject } from '@angular/core';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore/lite';
import { WorkerApi } from '../../core/api/worker-api';
import { FIRESTORE_LITE } from '../../core/firebase/firebase.providers';
import { QueryInput } from '../models';

export interface QuerySubmission {
  /** Cloudflare Turnstile token (required once the Worker is live). */
  turnstileToken?: string;
  /** Reuse the same key when retrying a failed attempt, so no duplicate is stored. */
  idempotencyKey: string;
}

/**
 * Public enquiries (general or "Ask the doctor").
 * With the Worker configured: Turnstile → validation → write → email (ADR-004).
 * Before that (legacy rules still allow a validated public create): direct Firestore write.
 */
@Service()
export class QueryRepository {
  private readonly db = inject(FIRESTORE_LITE);
  private readonly api = inject(WorkerApi);

  /** True when submissions go through the Worker and so need a Turnstile token. */
  readonly needsCaptcha = this.api.configured;

  async create(input: QueryInput, submission: QuerySubmission): Promise<void> {
    const { doctorId, ...rest } = input;
    if (this.api.configured) {
      await this.api.post(
        doctorId ? '/forms/ask-doctor' : '/forms/contact',
        {
          name: rest.patientName,
          email: rest.patientEmail,
          phone: rest.patientMobileNo,
          message: rest.message,
          doctorId,
          turnstileToken: submission.turnstileToken,
        },
        { idempotencyKey: submission.idempotencyKey },
      );
      return;
    }
    await addDoc(collection(this.db, 'queries'), {
      ...rest,
      ...(doctorId ? { doctorId } : {}),
      status: 'pending',
      createdAt: serverTimestamp(),
    });
  }
}
