import { Routes } from '@angular/router';

const placeholder = () => import('../../shared/ui/placeholder.page').then((m) => m.PlaceholderPage);

export const DOCTOR_PAGES: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/dashboard.page').then((m) => m.DoctorDashboardPage),
    title: 'Dashboard',
  },
  {
    path: 'calendar',
    loadComponent: () => import('./pages/calendar.page').then((m) => m.DoctorCalendarPage),
    title: 'Calendar',
  },
  {
    path: 'requests',
    loadComponent: () => import('./pages/requests.page').then((m) => m.DoctorRequestsPage),
    title: 'Requests',
  },
  { path: 'patients', loadComponent: placeholder, data: { title: 'Patients', phase: 'P8' } },
  {
    path: 'questions',
    loadComponent: () => import('./pages/questions.page').then((m) => m.DoctorQuestionsPage),
    title: 'Questions',
  },
  {
    path: 'content',
    loadComponent: () => import('./pages/content.page').then((m) => m.DoctorContentPage),
    title: 'FAQs & blog',
  },
  {
    path: 'content/blog/:id',
    loadComponent: () => import('./pages/blog-editor.page').then((m) => m.DoctorBlogEditorPage),
    title: 'Blog post',
  },
  {
    path: 'profile',
    loadComponent: () => import('./pages/profile.page').then((m) => m.DoctorProfilePage),
    title: 'Profile',
  },
  {
    path: 'practice',
    loadComponent: () => import('./pages/practice.page').then((m) => m.DoctorPracticePage),
    title: 'Practice',
  },
  {
    path: 'availability',
    loadComponent: () => import('./pages/availability.page').then((m) => m.DoctorAvailabilityPage),
    title: 'Availability',
  },
  {
    path: 'payments',
    loadComponent: () => import('./pages/payments.page').then((m) => m.DoctorPaymentsPage),
    title: 'Payments & booking',
  },
  { path: 'settings', redirectTo: 'profile' },
];
