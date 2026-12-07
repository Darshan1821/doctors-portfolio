import { Routes } from '@angular/router';

/** Admin area pages (P5, PRD §5.4). */
export const ADMIN_PAGES: Routes = [
  {
    path: '',
    title: 'Admin',
    loadComponent: () => import('./pages/dashboard.page').then((m) => m.AdminDashboardPage),
  },
  {
    path: 'doctors',
    title: 'Doctors · Admin',
    loadComponent: () => import('./pages/doctors.page').then((m) => m.AdminDoctorsPage),
  },
  {
    path: 'clinics',
    title: 'Clinics · Admin',
    loadComponent: () => import('./pages/clinics.page').then((m) => m.AdminClinicsPage),
  },
  {
    path: 'treatments',
    title: 'Treatments · Admin',
    loadComponent: () => import('./pages/treatments.page').then((m) => m.AdminTreatmentsPage),
  },
  {
    path: 'inbox',
    title: 'Inbox · Admin',
    loadComponent: () => import('./pages/inbox.page').then((m) => m.AdminInboxPage),
  },
  {
    path: 'content',
    title: 'Content · Admin',
    loadComponent: () => import('./pages/content.page').then((m) => m.AdminContentPage),
  },
  {
    path: 'users',
    title: 'Users · Admin',
    loadComponent: () => import('./pages/users.page').then((m) => m.AdminUsersPage),
  },
  {
    path: 'audit',
    title: 'Audit log · Admin',
    loadComponent: () => import('./pages/audit.page').then((m) => m.AdminAuditPage),
  },
  {
    path: 'settings',
    title: 'Site settings · Admin',
    loadComponent: () => import('./pages/settings.page').then((m) => m.AdminSettingsPage),
  },
  // Old links from notifications/emails.
  { path: 'queries', redirectTo: 'inbox' },
];
