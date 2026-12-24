import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { adminGuard } from './admin.guard';
import { memberGuard } from './member.guard';
import { staffGuard } from './staff.guard';
import { AuthService } from '../service/auth.service';

const ROUTE = {} as ActivatedRouteSnapshot;

/**
 * Row 185 (role guards) + row 129 (branded 403): an authenticated user whose
 * role does not match the route lands on /403; anonymous users keep the
 * /login redirect with returnUrl.
 */
describe('role guards', () => {
  let role: string | null;
  let authenticated: boolean;

  const run = (guard: typeof adminGuard, url = '/book'): boolean | UrlTree => {
    TestBed.inject(Router);
    return TestBed.runInInjectionContext(() =>
      guard(ROUTE, { url } as RouterStateSnapshot),
    ) as boolean | UrlTree;
  };

  beforeEach(() => {
    role = 'MEMBER';
    authenticated = true;
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: () => authenticated,
            role: () => role,
          },
        },
      ],
    });
  });

  it('adminGuard sends non-admins to /403 and anonymous users to /login with returnUrl', () => {
    expect(String(run(adminGuard))).toBe('/403');

    authenticated = false;
    const result = run(adminGuard, '/staff-accounts');
    expect(result instanceof UrlTree).toBe(true);
    expect((result as UrlTree).toString()).toBe('/login?returnUrl=%2Fstaff-accounts');
  });

  it('memberGuard sends staff/admins to /403 and lets members through', () => {
    role = 'ADMIN';
    expect(String(run(memberGuard))).toBe('/403');

    role = 'MEMBER';
    expect(run(memberGuard)).toBe(true);
  });

  it('staffGuard sends members to /403 and keeps LIBRARIAN/ADMIN', () => {
    role = 'MEMBER';
    expect(String(run(staffGuard))).toBe('/403');

    role = 'LIBRARIAN';
    expect(run(staffGuard)).toBe(true);

    role = 'ADMIN';
    expect(run(staffGuard)).toBe(true);
  });
});
