import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { TreatmentRepository } from '../../data/repositories/treatment.repository';
import { slugOf } from '../../data/slug';

/**
 * Old site links: `/treatment?categoryId=<id>` → `/treatments/<slug>` (P3, keeps
 * shared/bookmarked links working after cutover). Runs in the browser only.
 */
export const legacyTreatmentRedirect: CanActivateFn = async (route) => {
  const router = inject(Router);
  const id = route.queryParamMap.get('categoryId');
  if (!id) return router.parseUrl('/treatments');
  try {
    const category = await inject(TreatmentRepository).getCategory(id);
    return router.parseUrl(category ? `/treatments/${slugOf(category)}` : '/treatments');
  } catch {
    return router.parseUrl('/treatments');
  }
};
