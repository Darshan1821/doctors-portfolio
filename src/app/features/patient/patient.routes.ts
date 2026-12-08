import {
  LucideUserRound,
  LucideCalendarDays,
  LucideCalendarPlus,
  LucideFileText,
  LucideLayoutDashboard,
} from '@lucide/angular';
import { Routes } from '@angular/router';
import { requireRole } from '../../core/auth/role.guard';
import { provideFirestoreFull } from '../../core/firebase/firestore-full.providers';
import { SignInRouteData } from '../../shared/ui/sign-in.page';
import { NavItem } from '../../shared/ui/area-shell';
import { FirestoreData } from '../../data/firestore-data';
import { PatientStore } from './data/patient-store';

const nav: NavItem[] = [
  { label: 'Dashboard', path: '/patient', icon: LucideLayoutDashboard },
  { label: 'Book', path: '/patient/book', icon: LucideCalendarPlus },
  { label: 'Appointments', path: '/patient/appointments', icon: LucideCalendarDays },
  { label: 'Records', path: '/patient/records', icon: LucideFileText },
  { label: 'My details', path: '/patient/profile', icon: LucideUserRound },
];

export const PATIENT_ROUTES: Routes = [
  {
    path: '',
    providers: [provideFirestoreFull(), FirestoreData, PatientStore],
    children: [
      {
        path: 'sign-in',
        loadComponent: () => import('../../shared/ui/sign-in.page').then((m) => m.SignInPage),
        data: {
          title: 'Patient sign-in',
          subtitle: 'Book appointments, see your prescriptions and reports.',
          next: '/patient',
          deniedMessage: 'Please sign in to continue.',
        } satisfies SignInRouteData,
      },
      {
        // Printable pages stand alone (no sidebar or header on paper).
        path: 'print',
        canMatch: [requireRole('patient', '/patient/sign-in')],
        children: [
          {
            path: 'rx/:id',
            loadComponent: () => import('./print/rx-print.page').then((m) => m.PatientRxPrintPage),
            title: 'Print prescription',
          },
          {
            path: 'receipt/:id',
            loadComponent: () =>
              import('./print/receipt-print.page').then((m) => m.ReceiptPrintPage),
            title: 'Receipt',
          },
          {
            path: 'report/:id',
            loadComponent: () => import('./print/report-print.page').then((m) => m.ReportPrintPage),
            title: 'Print report',
          },
        ],
      },
      {
        path: '',
        canMatch: [requireRole('patient', '/patient/sign-in')],
        loadComponent: () => import('../../shared/ui/area-shell').then((m) => m.AreaShell),
        data: { areaLabel: 'Patient', nav },
        loadChildren: () => import('./patient.pages').then((m) => m.PATIENT_PAGES),
      },
    ],
  },
];
