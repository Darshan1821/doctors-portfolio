import {
  LucideHospital,
  LucideScrollText,
  LucideInbox,
  LucideLayoutDashboard,
  LucideLeaf,
  LucideNewspaper,
  LucideSettings,
  LucideStethoscope,
  LucideUsers,
} from '@lucide/angular';
import { Routes } from '@angular/router';
import { requireRole } from '../../core/auth/role.guard';
import { provideFirestoreFull } from '../../core/firebase/firestore-full.providers';
import { AdminData } from '../../data/admin-data';
import { SignInRouteData } from '../../shared/ui/sign-in.page';
import { NavItem } from '../../shared/ui/area-shell';

const nav: NavItem[] = [
  { label: 'Dashboard', path: '/admin', icon: LucideLayoutDashboard },
  { label: 'Doctors', path: '/admin/doctors', icon: LucideStethoscope },
  { label: 'Inbox', path: '/admin/inbox', icon: LucideInbox },
  { label: 'Clinics', path: '/admin/clinics', icon: LucideHospital },
  { label: 'Treatments', path: '/admin/treatments', icon: LucideLeaf },
  { label: 'Content', path: '/admin/content', icon: LucideNewspaper },
  { label: 'Users', path: '/admin/users', icon: LucideUsers },
  { label: 'Audit log', path: '/admin/audit', icon: LucideScrollText },
  { label: 'Site settings', path: '/admin/settings', icon: LucideSettings },
];

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    providers: [provideFirestoreFull(), AdminData],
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
