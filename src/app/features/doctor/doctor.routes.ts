import {
  LucideCalendarDays,
  LucideClock,
  LucideInbox,
  LucideLayoutDashboard,
  LucideListOrdered,
  LucideMessageCircleQuestionMark,
  LucideNewspaper,
  LucidePill,
  LucideChartColumn,
  LucideReceiptIndianRupee,
  LucideStar,
  LucideStethoscope,
  LucideUserRound,
  LucideUsers,
  LucideWallet,
} from '@lucide/angular';
import { Routes } from '@angular/router';
import { requireRole } from '../../core/auth/role.guard';
import { provideFirestoreFull } from '../../core/firebase/firestore-full.providers';
import { FirestoreData } from '../../data/firestore-data';
import { DoctorWorkspace } from './data/workspace';
import { DoctorBookings } from './data/bookings';
import { DoctorPatients } from './data/patients';
import { DoctorPrescriptions } from './data/prescriptions';
import { SignInRouteData } from '../../shared/ui/sign-in.page';
import { NavItem } from '../../shared/ui/area-shell';

const nav: NavItem[] = [
  { label: 'Dashboard', path: '/doctor', icon: LucideLayoutDashboard },
  { label: 'Today', path: '/doctor/today', icon: LucideListOrdered },
  { label: 'Calendar', path: '/doctor/calendar', icon: LucideCalendarDays },
  { label: 'Requests', path: '/doctor/requests', icon: LucideInbox },
  { label: 'Patients', path: '/doctor/patients', icon: LucideUsers },
  { label: 'Prescribing', path: '/doctor/prescribing', icon: LucidePill },
  { label: 'Questions', path: '/doctor/questions', icon: LucideMessageCircleQuestionMark },
  { label: 'Feedback', path: '/doctor/feedback', icon: LucideStar },
  { label: 'FAQs & blog', path: '/doctor/content', icon: LucideNewspaper },
  { label: 'Profile', path: '/doctor/profile', icon: LucideUserRound },
  { label: 'Practice', path: '/doctor/practice', icon: LucideStethoscope },
  { label: 'Availability', path: '/doctor/availability', icon: LucideClock },
  { label: 'Ledger', path: '/doctor/ledger', icon: LucideReceiptIndianRupee },
  { label: 'Insights', path: '/doctor/insights', icon: LucideChartColumn },
  { label: 'Payments & booking', path: '/doctor/payments', icon: LucideWallet },
];

export const DOCTOR_ROUTES: Routes = [
  {
    path: '',
    providers: [
      provideFirestoreFull(),
      FirestoreData,
      DoctorWorkspace,
      DoctorBookings,
      DoctorPatients,
      DoctorPrescriptions,
    ],
    children: [
      {
        path: 'sign-in',
        loadComponent: () => import('../../shared/ui/sign-in.page').then((m) => m.SignInPage),
        data: {
          title: 'Doctor sign-in',
          subtitle: 'Manage appointments, patients and prescriptions.',
          next: '/doctor',
          deniedMessage: 'Your account is not an approved doctor yet.',
          deniedLink: { label: 'Apply, or check your application', path: '/doctor/register' },
        } satisfies SignInRouteData,
      },
      {
        path: 'apply',
        loadComponent: () => import('../../shared/ui/sign-in.page').then((m) => m.SignInPage),
        data: {
          title: 'Apply as a doctor',
          subtitle: 'Sign in with Google to start or check your application.',
          next: '/doctor/register',
          deniedMessage: '',
        } satisfies SignInRouteData,
      },
      {
        path: 'register',
        // Any signed-in account may apply ("patient" = signed in).
        canMatch: [requireRole('patient', '/doctor/apply')],
        loadComponent: () => import('./pages/register.page').then((m) => m.DoctorRegisterPage),
        title: 'Join as a doctor',
      },
      {
        // Printable pages stand alone (no sidebar or header on paper).
        path: 'print/rx/:id',
        canMatch: [requireRole('doctor', '/doctor/sign-in')],
        loadComponent: () => import('./pages/rx-print.page').then((m) => m.DoctorRxPrintPage),
        title: 'Print prescription',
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
