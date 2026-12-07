import { Routes } from '@angular/router';

const placeholder = () => import('../../shared/ui/placeholder.page').then((m) => m.PlaceholderPage);

export const DOCTOR_PAGES: Routes = [
  { path: '', loadComponent: placeholder, data: { title: 'Doctor dashboard', phase: 'P7' } },
  { path: 'calendar', loadComponent: placeholder, data: { title: 'Calendar', phase: 'P7' } },
  { path: 'requests', loadComponent: placeholder, data: { title: 'Requests', phase: 'P7' } },
  { path: 'patients', loadComponent: placeholder, data: { title: 'Patients', phase: 'P8' } },
  { path: 'settings', loadComponent: placeholder, data: { title: 'Settings', phase: 'P6' } },
];
