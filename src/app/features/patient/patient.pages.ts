import { Routes } from '@angular/router';

const placeholder = () => import('../../shared/ui/placeholder.page').then((m) => m.PlaceholderPage);

export const PATIENT_PAGES: Routes = [
  { path: '', loadComponent: placeholder, data: { title: 'Your dashboard', phase: 'P7' } },
  { path: 'book', loadComponent: placeholder, data: { title: 'Book an appointment', phase: 'P7' } },
  {
    path: 'appointments',
    loadComponent: placeholder,
    data: { title: 'Appointments', phase: 'P7' },
  },
  { path: 'records', loadComponent: placeholder, data: { title: 'Records', phase: 'P8' } },
];
