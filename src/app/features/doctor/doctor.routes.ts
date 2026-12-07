import {
  LucideCalendarDays,
  LucideInbox,
  LucideLayoutDashboard,
  LucideSettings,
  LucideUsers,
} from '@lucide/angular';
import { Routes } from '@angular/router';
import { requireRole } from '../../core/auth/role.guard';
import { provideFirestoreFull } from '../../core/firebase/firestore-full.providers';
import { SignInRouteData } from '../../shared/ui/sign-in.page';
import { NavItem } from '../../shared/ui/area-shell';

const nav: NavItem[] = [
  { label: 'Dashboard', path: '/doctor', icon: LucideLayoutDashboard },
  { label: 'Calendar', path: '/doctor/calendar', icon: LucideCalendarDays },
  { label: 'Requests', path: '/doctor/requests', icon: LucideInbox },
  { label: 'Patients', path: '/doctor/patients', icon: LucideUsers },
  { label: 'Settings', path: '/doctor/settings', icon: LucideSettings },
];

export const DOCTOR_ROUTES: Routes = [
  {
    path: '',
    providers: [provideFirestoreFull()],
    children: [
      {
        path: 'sign-in',
        loadComponent: () => import('../../shared/ui/sign-in.page').then((m) => m.SignInPage),
        data: {
          title: 'Doctor sign-in',
          subtitle: 'Manage appointments, patients and prescriptions.',
          next: '/doctor',
          deniedMessage: 'Your account is not an approved doctor yet.',
          deniedLink: { label: 'Apply / check application status', path: '/doctor/register' },
        } satisfies SignInRouteData,
      },
      {
        path: 'register',
        loadComponent: () =>
          import('../../shared/ui/placeholder.page').then((m) => m.PlaceholderPage),
        data: { title: 'Doctor registration', phase: 'P6' },
      },
      {
        path: '',
        canMatch: [requireRole('doctor', '/doctor/sign-in')],
        loadComponent: () => import('../../shared/ui/area-shell').then((m) => m.AreaShell),
        data: { areaLabel: 'Doctor', nav },
        loadChildren: () => import('./doctor.pages').then((m) => m.DOCTOR_PAGES),
      },
    ],
  },
];
