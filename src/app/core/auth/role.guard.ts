import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { AppRole } from '../../data/models';
import { AuthStore } from './auth.store';

/**
 * Lets the route match only for users holding `role`; otherwise redirects to
 * that area's sign-in page. Rules enforce the same on the data side.
 */
export function requireRole(role: AppRole, signInPath: string): CanMatchFn {
  return async () => {
    const auth = inject(AuthStore);
    const router = inject(Router);
    await auth.whenReady();
    if (!auth.isSignedIn()) return router.parseUrl(signInPath);
    if (auth.hasRole(role)) return true;
    // Signed in but lacking the role: the sign-in page explains why.
    return router.parseUrl(`${signInPath}?denied=1`);
  };
}
