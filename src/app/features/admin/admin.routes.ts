import { Routes } from '@angular/router';
import { requireRole } from '../../core/auth/role.guard';
import { provideFirestoreFull } from '../../core/firebase/firestore-full.providers';
import { SignInRouteData } from '../../shared/ui/sign-in.page';
import { NavItem } from '../../shared/ui/area-shell';

const nav: NavItem[] = [
  { label: 'Dashboard', path: '/admin' },
  { label: 'Doctors', path: '/admin/doctors' },
  { label: 'Clinics', path: '/admin/clinics' },
  { label: 'Treatments', path: '/admin/treatments' },
  { label: 'Queries', path: '/admin/queries' },
  { label: 'Settings', path: '/admin/settings' },
];

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    providers: [provideFirestoreFull()],
    children: [
      {
        path: 'sign-in',
        loadComponent: () => import('../../shared/ui/sign-in.page').then((m) => m.SignInPage),
        data: {
          title: 'Admin sign-in',
          subtitle: 'Site administration.',
          next: '/admin',
          deniedMessage: 'This account does not have admin access.',
        } satisfies SignInRouteData,
      },
      {
        path: '',
        canMatch: [requireRole('admin', '/admin/sign-in')],
        loadComponent: () => import('../../shared/ui/area-shell').then((m) => m.AreaShell),
        data: { areaLabel: 'Admin', nav },
        loadChildren: () => import('./admin.pages').then((m) => m.ADMIN_PAGES),
      },
    ],
  },
];
