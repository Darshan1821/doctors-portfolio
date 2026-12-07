import { Routes } from '@angular/router';

const placeholder = () => import('../../shared/ui/placeholder.page').then((m) => m.PlaceholderPage);

export const ADMIN_PAGES: Routes = [
  { path: '', loadComponent: placeholder, data: { title: 'Admin dashboard', phase: 'P5' } },
  { path: 'doctors', loadComponent: placeholder, data: { title: 'Doctor approvals', phase: 'P5' } },
  { path: 'clinics', loadComponent: placeholder, data: { title: 'Clinics', phase: 'P5' } },
  { path: 'treatments', loadComponent: placeholder, data: { title: 'Treatments', phase: 'P5' } },
  {
    path: 'queries',
    loadComponent: placeholder,
    data: { title: 'Queries & feedback', phase: 'P5' },
  },
  { path: 'settings', loadComponent: placeholder, data: { title: 'Site settings', phase: 'P5' } },
];
