import { Service, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ApiError } from '../../core/api/worker-api';

/** Short confirmations and readable errors for admin actions. */
@Service()
export class Toast {
  private readonly bar = inject(MatSnackBar);

  ok(message: string): void {
    this.bar.open(message, undefined, { duration: 3000, politeness: 'polite' });
  }

  error(err: unknown, fallback = 'That did not work. Please try again.'): void {
    this.bar.open(errorMessage(err, fallback), 'Dismiss', {
      duration: 8000,
      politeness: 'assertive',
    });
  }
}

export function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.status > 0) return err.message;
  const code = (err as { code?: string } | null)?.code;
  if (code === 'permission-denied') return 'You do not have permission to do this.';
  if (code === 'resource-exhausted')
    return 'The clinic system is busy right now. Please try again in a few hours.';
  if (code === 'unavailable') return 'You appear to be offline. Please try again.';
  return fallback;
}
