import { Routes } from '@angular/router';

export const PATIENT_PAGES: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/dashboard.page').then((m) => m.PatientDashboardPage),
    title: 'Your dashboard',
  },
  {
    path: 'book',
    loadComponent: () => import('./pages/book.page').then((m) => m.PatientBookPage),
    title: 'Book an appointment',
  },
  {
    path: 'appointments',
    loadComponent: () => import('./pages/appointments.page').then((m) => m.PatientAppointmentsPage),
    title: 'Appointments',
  },
  {
    path: 'appointments/:id',
    loadComponent: () => import('./pages/appointment.page').then((m) => m.PatientAppointmentPage),
    title: 'Appointment',
  },
  {
    path: 'profile',
    loadComponent: () => import('./pages/profile.page').then((m) => m.PatientProfilePage),
    title: 'Your details',
  },
  {
    path: 'records',
    loadComponent: () => import('./pages/records.page').then((m) => m.PatientRecordsPage),
    title: 'Records',
  },
  {
    path: 'records/rx/:id',
    loadComponent: () => import('./pages/rx.page').then((m) => m.PatientRxPage),
    title: 'Prescription',
  },
];
