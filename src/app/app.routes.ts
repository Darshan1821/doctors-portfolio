import { Routes } from '@angular/router';

/** Four lazily loaded areas (PRD §1, ADR-001). Features never import each other. */
export const routes: Routes = [
  {
    path: 'patient',
    loadChildren: () => import('./features/patient/patient.routes').then((m) => m.PATIENT_ROUTES),
  },
  {
    path: 'doctor',
    loadChildren: () => import('./features/doctor/doctor.routes').then((m) => m.DOCTOR_ROUTES),
  },
  {
    path: 'admin',
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  {
    path: 'kitchen-sink',
    loadComponent: () => import('./features/dev/kitchen-sink.page').then((m) => m.KitchenSinkPage),
  },
  {
    path: 'not-found',
    loadComponent: () => import('./shared/ui/not-found.page').then((m) => m.NotFoundPage),
  },
  {
    path: '',
    loadChildren: () => import('./features/hero/hero.routes').then((m) => m.HERO_ROUTES),
  },
  { path: '**', redirectTo: 'not-found' },
];
