import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { legacyTreatmentRedirect } from './legacy-redirect';

/** Public site (PRD §5.1). Every page except the legacy redirect is prerendered. */
export const HERO_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./hero-shell').then((m) => m.HeroShell),
    children: [
      { path: '', loadComponent: () => import('./home/home.page').then((m) => m.HomePage) },
      {
        path: 'treatments',
        loadComponent: () => import('./treatments/treatments.page').then((m) => m.TreatmentsPage),
      },
      {
        path: 'treatments/:category',
        loadComponent: () => import('./treatments/category.page').then((m) => m.CategoryPage),
      },
      {
        path: 'treatments/:category/:treatment',
        loadComponent: () => import('./treatments/treatment.page').then((m) => m.TreatmentPage),
      },
      {
        path: 'doctors',
        loadComponent: () => import('./doctors/doctors.page').then((m) => m.DoctorsPage),
      },
      {
        path: 'doctors/:slug',
        loadComponent: () =>
          import('./doctors/doctor-profile.page').then((m) => m.DoctorProfilePage),
      },
      {
        path: 'clinics',
        loadComponent: () => import('./clinics/clinics.page').then((m) => m.ClinicsPage),
      },
      { path: 'faq', loadComponent: () => import('./faq/faq.page').then((m) => m.FaqPage) },
      {
        path: 'privacy',
        loadComponent: () => import('./legal/legal.page').then((m) => m.LegalPage),
        data: { kind: 'privacy' },
      },
      {
        path: 'terms',
        loadComponent: () => import('./legal/legal.page').then((m) => m.LegalPage),
        data: { kind: 'terms' },
      },
      {
        path: 'rx',
        loadComponent: () => import('./rx-verify/rx-verify.page').then((m) => m.RxVerifyPage),
      },
      {
        path: 'rx/:code',
        loadComponent: () => import('./rx-verify/rx-verify.page').then((m) => m.RxVerifyPage),
      },
      {
        path: 'testimonials',
        loadComponent: () =>
          import('./testimonials/testimonials.page').then((m) => m.TestimonialsPage),
      },
      {
        path: 'prakriti',
        loadComponent: () => import('./prakriti/prakriti.page').then((m) => m.PrakritiPage),
      },
      {
        path: 'blog',
        loadComponent: () => import('./blog/blog-list.page').then((m) => m.BlogListPage),
      },
      {
        path: 'blog/:slug',
        loadComponent: () => import('./blog/blog-post.page').then((m) => m.BlogPostPage),
      },

      // Legacy URLs from the current site.
      { path: 'home', redirectTo: '', pathMatch: 'full' },
      { path: 'treatment', canActivate: [legacyTreatmentRedirect], children: [] },
      { path: 'feedback', redirectTo: 'patient', pathMatch: 'full' },
      // No separate contact page: the form lives on the home page (#contact).
      {
        path: 'contact',
        pathMatch: 'full',
        redirectTo: () => inject(Router).createUrlTree(['/'], { fragment: 'contact' }),
      },
    ],
  },
];
