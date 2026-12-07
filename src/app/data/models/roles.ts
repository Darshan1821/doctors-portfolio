/** Roles come from Firebase Auth custom claims (PRD §4). Patients are any signed-in user. */
export type AppRole = 'patient' | 'doctor' | 'admin';

export interface RoleClaims {
  admin?: boolean;
  doctor?: boolean;
}
