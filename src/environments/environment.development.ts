import { AppEnvironment } from '../app/core/config/app-environment';
import { baseEnvironment as prod } from './environment.base';

/** Local development: talks to the Firebase emulators (`npm run emulators`). */
export const environment: AppEnvironment = {
  ...prod,
  production: false,
  useEmulators: true,
  siteUrl: 'http://localhost:4200',
  webAnalyticsToken: '',
  firebase: { ...prod.firebase, projectId: 'demo-doctors-portfolio' },
};
