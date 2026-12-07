import type { Caller } from '../auth';
import type { FsWrite } from '../firestore/client';
import { SERVER_TIME } from '../firestore/values';

export type AuditAction =
  | 'doctor.approve'
  | 'doctor.reject'
  | 'doctor.suspend'
  | 'doctor.reinstate'
  | 'admin.grant'
  | 'admin.revoke';

/**
 * An `auditLog` entry, committed in the same batch as the change it records
 * (ADM-11). Admin-readable only; never written by clients.
 */
export function auditWrite(
  actor: Caller,
  action: AuditAction,
  target: { type: 'user' | 'doctor' | 'application'; id: string; label?: string },
  details: Record<string, unknown> = {},
): FsWrite {
  return {
    op: 'create',
    path: `auditLog/${crypto.randomUUID()}`,
    data: {
      actorUid: actor.uid,
      actorEmail: actor.email,
      action,
      targetType: target.type,
      targetId: target.id,
      targetLabel: target.label ?? null,
      details,
      at: SERVER_TIME,
    },
  };
}
