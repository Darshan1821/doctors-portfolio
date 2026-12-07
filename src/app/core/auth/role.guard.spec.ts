import { TestBed } from '@angular/core/testing';
import {
  PartialMatchRouteSnapshot,
  Route,
  Router,
  UrlSegment,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { AppRole } from '../../data/models';
import { AuthStore } from './auth.store';
import { requireRole } from './role.guard';

function fakeAuth(signedIn: boolean, roles: AppRole[]) {
  return {
    whenReady: () => Promise.resolve(),
    isSignedIn: () => signedIn,
    hasRole: (r: AppRole) => roles.includes(r),
  };
}

async function run(auth: ReturnType<typeof fakeAuth>, role: AppRole) {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: AuthStore, useValue: auth }],
  });
  const guard = requireRole(role, '/doctor/sign-in');
  return TestBed.runInInjectionContext(() =>
    guard({} as Route, [] as UrlSegment[], {} as PartialMatchRouteSnapshot),
  );
}

const asUrl = (result: unknown) => TestBed.inject(Router).serializeUrl(result as UrlTree);

describe('requireRole', () => {
  it('allows a user holding the role', async () => {
    expect(await run(fakeAuth(true, ['patient', 'doctor']), 'doctor')).toBe(true);
  });

  it('sends anonymous users to the sign-in page', async () => {
    expect(asUrl(await run(fakeAuth(false, []), 'doctor'))).toBe('/doctor/sign-in');
  });

  it('flags signed-in users without the role as denied', async () => {
    expect(asUrl(await run(fakeAuth(true, ['patient']), 'doctor'))).toBe(
      '/doctor/sign-in?denied=1',
    );
  });
});
