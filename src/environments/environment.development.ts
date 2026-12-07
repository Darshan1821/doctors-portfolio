import { AppEnvironment } from '../app/core/config/app-environment';
import { environment as prod } from './environment';

/** Local development: talks to the Firebase emulators (`npm run emulators`). */
export const environment: AppEnvironment = {
  ...prod,
  production: false,
  useEmulators: true,
  siteUrl: 'http://localhost:4200',
  firebase: { ...prod.firebase, projectId: 'demo-doctors-portfolio' },
};
