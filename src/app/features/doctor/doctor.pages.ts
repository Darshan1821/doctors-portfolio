import { Routes } from '@angular/router';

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
  {
    path: 'patients',
    loadComponent: () => import('./pages/patients.page').then((m) => m.DoctorPatientsPage),
    title: 'Patients',
  },
  {
    path: 'patients/:id',
    loadComponent: () => import('./pages/patient-chart.page').then((m) => m.DoctorPatientChartPage),
    title: 'Patient',
  },
  {
    path: 'rx/:id',
    loadComponent: () => import('./pages/rx-writer.page').then((m) => m.DoctorRxWriterPage),
    title: 'Prescription',
  },
  {
    path: 'prescribing',
    loadComponent: () => import('./pages/prescribing.page').then((m) => m.DoctorPrescribingPage),
    title: 'Prescribing',
  },
  {
    path: 'today',
    loadComponent: () => import('./pages/queue.page').then((m) => m.DoctorQueuePage),
    title: 'Today',
  },
  {
    path: 'ledger',
    loadComponent: () => import('./pages/ledger.page').then((m) => m.DoctorLedgerPage),
    title: 'Ledger',
  },
  {
    path: 'insights',
    loadComponent: () => import('./pages/insights.page').then((m) => m.DoctorInsightsPage),
    title: 'Insights',
  },
  {
    path: 'feedback',
    loadComponent: () => import('./pages/feedback.page').then((m) => m.DoctorFeedbackPage),
    title: 'Feedback',
  },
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
