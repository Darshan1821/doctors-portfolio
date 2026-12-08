import { PLATFORM_ID, Service, computed, inject, signal } from '@angular/core';
import { clearOfflineRx } from '../../data/clinical/offline-rx';
import { isPlatformBrowser } from '@angular/common';
import {
  Auth,
  GoogleAuthProvider,
  connectAuthEmulator,
  getAuth,
  User,
  getIdTokenResult,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { APP_ENVIRONMENT } from '../config/app-environment';
import { FIREBASE_APP, emulatorConnected } from '../firebase/firebase.providers';
import { AppRole, RoleClaims } from '../../data/models';

export interface SessionUser {
  uid: string;
  name: string | null;
  email: string | null;
  photoUrl: string | null;
}

/**
 * Single source of truth for the signed-in user and their roles.
 * Roles come from custom claims set by the Worker / admin script (PRD §4).
 */
@Service()
export class AuthStore {
  private readonly auth = createAuth();

  private readonly _user = signal<SessionUser | null>(null);
  private readonly _claims = signal<RoleClaims>({});
  /** False until Firebase has restored (or ruled out) a session. Always true on the server. */
  private readonly _ready = signal(this.auth === null);

  readonly user = this._user.asReadonly();
  readonly ready = this._ready.asReadonly();
  readonly isSignedIn = computed(() => this._user() !== null);
  readonly roles = computed<AppRole[]>(() => {
    if (!this._user()) return [];
    const claims = this._claims();
    const roles: AppRole[] = ['patient'];
    if (claims.doctor) roles.push('doctor');
    if (claims.admin) roles.push('admin');
    return roles;
  });

  private readyResolvers: (() => void)[] = [];

  constructor() {
    if (!this.auth) return;
    onAuthStateChanged(this.auth, async (user) => {
      await this.applyUser(user);
      this._ready.set(true);
      this.readyResolvers.splice(0).forEach((resolve) => resolve());
    });
  }

  /** Resolves once the initial auth state is known (used by guards). */
  whenReady(): Promise<void> {
    return this._ready() ? Promise.resolve() : new Promise((r) => this.readyResolvers.push(r));
  }

  hasRole(role: AppRole): boolean {
    return this.roles().includes(role);
  }

  async signInWithGoogle(): Promise<void> {
    if (!this.auth) return;
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const { user } = await signInWithPopup(this.auth, provider);
    await this.applyUser(user);
  }

  /** Re-reads claims, e.g. right after an admin approves a doctor. */
  async refreshClaims(): Promise<void> {
    const user = this.auth?.currentUser ?? null;
    if (user) {
      await user.getIdToken(true);
      await this.applyUser(user);
    }
  }

  async getIdToken(): Promise<string | null> {
    return (await this.auth?.currentUser?.getIdToken()) ?? null;
  }

  async signOut(): Promise<void> {
    if (this.auth) await signOut(this.auth);
    clearOfflineRx();
  }

  private async applyUser(user: User | null): Promise<void> {
    if (!user) {
      this._user.set(null);
      this._claims.set({});
      return;
    }
    // Offline with an expired token this throws: keep the patient role, not a stuck guard.
    const token = await getIdTokenResult(user).catch(() => null);
    this._claims.set({
      admin: token?.claims['admin'] === true,
      doctor: token?.claims['doctor'] === true,
    });
    this._user.set({
      uid: user.uid,
      name: user.displayName,
      email: user.email,
      photoUrl: user.photoURL,
    });
  }
}

/** Browser-only Firebase Auth instance; `null` while prerendering. */
function createAuth(): Auth | null {
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return null;
  const auth = getAuth(inject(FIREBASE_APP));
  if (inject(APP_ENVIRONMENT).useEmulators && !emulatorConnected.has(auth)) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    emulatorConnected.add(auth);
  }
  return auth;
}
