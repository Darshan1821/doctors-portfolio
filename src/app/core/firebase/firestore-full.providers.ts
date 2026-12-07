import {
  EnvironmentProviders,
  InjectionToken,
  inject,
  makeEnvironmentProviders,
} from '@angular/core';
import { Firestore, connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { APP_ENVIRONMENT } from '../config/app-environment';
import { EMULATOR_HOST, FIREBASE_APP, emulatorConnected } from './firebase.providers';

/** Full Firestore SDK (realtime listeners, transactions). Signed-in areas only. */
export const FIRESTORE = new InjectionToken<Firestore>('FIRESTORE');

/** Add to a lazy route's `providers` (patient / doctor / admin). */
export function provideFirestoreFull(): EnvironmentProviders {
  return makeEnvironmentProviders([
    {
      provide: FIRESTORE,
      useFactory: () => {
        const db = getFirestore(inject(FIREBASE_APP));
        if (inject(APP_ENVIRONMENT).useEmulators && !emulatorConnected.has(db)) {
          connectFirestoreEmulator(db, EMULATOR_HOST, 8080);
          emulatorConnected.add(db);
        }
        return db;
      },
    },
  ]);
}
