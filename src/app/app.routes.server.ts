import { inject } from '@angular/core';
import { PrerenderFallback, RenderMode, ServerRoute } from '@angular/ssr';
import { doctorSlug } from './data/models';
import { ContentRepository } from './data/repositories/content.repository';
import { DoctorRepository } from './data/repositories/doctor.repository';
import { TreatmentRepository } from './data/repositories/treatment.repository';
import { slugOf } from './data/slug';

/**
 * Static output only (Firebase Hosting, Spark plan: no server).
 * Public pages are prerendered at build time from live Firestore data; anything added
 * later (a new blog post, say) still works through the client fallback until the
 * next deploy prerenders it. Signed-in areas render in the browser.
 */
export const serverRoutes: ServerRoute[] = [
  { path: 'patient/**', renderMode: RenderMode.Client },
  { path: 'doctor/**', renderMode: RenderMode.Client },
  { path: 'admin/**', renderMode: RenderMode.Client },
  { path: 'kitchen-sink', renderMode: RenderMode.Client },
  // Prescription verification: looked up live from the Worker, never prerendered.
  { path: 'rx/**', renderMode: RenderMode.Client },
  { path: 'rx', renderMode: RenderMode.Client },
  // Needs the query string, which prerendering cannot see.
  { path: 'treatment', renderMode: RenderMode.Client },
  // Redirects to /#contact; a fragment can't survive a prerendered redirect.
  { path: 'contact', renderMode: RenderMode.Client },
  {
    path: 'treatments/:category',
    renderMode: RenderMode.Prerender,
    fallback: PrerenderFallback.Client,
    async getPrerenderParams() {
      const categories = await inject(TreatmentRepository).listPublishedCategories();
      return categories.map((c) => ({ category: slugOf(c) }));
    },
  },
  {
    path: 'treatments/:category/:treatment',
    renderMode: RenderMode.Prerender,
    fallback: PrerenderFallback.Client,
    async getPrerenderParams() {
      const repo = inject(TreatmentRepository);
      const [categories, treatments] = await Promise.all([
        repo.listPublishedCategories(),
        repo.listAllPublishedTreatments(),
      ]);
      const bySlug = new Map(categories.map((c) => [c.id, slugOf(c)]));
      return treatments
        .filter((t) => bySlug.has(t.categoryId))
        .map((t) => ({ category: bySlug.get(t.categoryId)!, treatment: slugOf(t) }));
    },
  },
  {
    path: 'doctors/:slug',
    renderMode: RenderMode.Prerender,
    fallback: PrerenderFallback.Client,
    async getPrerenderParams() {
      const doctors = await inject(DoctorRepository).listPublished();
      return doctors.map((d) => ({ slug: doctorSlug(d) }));
    },
  },
  {
    path: 'blog/:slug',
    renderMode: RenderMode.Prerender,
    fallback: PrerenderFallback.Client,
    async getPrerenderParams() {
      const blogs = await inject(ContentRepository).listPublishedBlogs();
      return blogs.map((b) => ({ slug: b.slug! }));
    },
  },
  { path: '**', renderMode: RenderMode.Prerender },
];
