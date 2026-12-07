import {
  EnvironmentProviders,
  InjectionToken,
  inject,
  makeEnvironmentProviders,
} from '@angular/core';
import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import {
  Firestore as FirestoreLite,
  connectFirestoreEmulator as connectLiteEmulator,
  getFirestore as getFirestoreLite,
} from 'firebase/firestore/lite';
import { APP_ENVIRONMENT, AppEnvironment } from '../config/app-environment';

export const FIREBASE_APP = new InjectionToken<FirebaseApp>('FIREBASE_APP');

/**
 * Firestore **Lite** (one-shot REST reads, small bundle) for public/catalogue reads.
 * The full SDK (listeners, offline cache) is provided only inside signed-in
 * areas via `provideFirestoreFull()`, keeping it out of the public bundle.
 */
export const FIRESTORE_LITE = new InjectionToken<FirestoreLite>('FIRESTORE_LITE');

// Emulator connections must happen once per SDK instance, but prerendering
// bootstraps the app many times in one process.
export const emulatorConnected = new WeakSet<object>();

export const EMULATOR_HOST = '127.0.0.1';

/**
 * Firebase JS SDK wired into Angular DI (ADR-002: no AngularFire).
 * Only `data/` repositories and `core/auth` should inject these tokens.
 * Firebase Auth is created by `AuthStore`, which only signed-in areas load.
 */
export function provideFirebase(env: AppEnvironment): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: APP_ENVIRONMENT, useValue: env },
    {
      provide: FIREBASE_APP,
      useFactory: () => (getApps().length ? getApp() : initializeApp(env.firebase)),
    },
    {
      provide: FIRESTORE_LITE,
      useFactory: () => {
        const db = getFirestoreLite(inject(FIREBASE_APP));
        if (env.useEmulators && !emulatorConnected.has(db)) {
          connectLiteEmulator(db, EMULATOR_HOST, 8080);
          emulatorConnected.add(db);
        }
        return db;
      },
    },
  ]);
}
