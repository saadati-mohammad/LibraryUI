import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { PERMISSIONS } from '../security/permissions';
import { permissionGuard } from './permission.guard';

function fakeJwt(expSeconds: number): string {
  const payload = btoa(JSON.stringify({ sub: 'user', exp: expSeconds }))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `header.${payload}.signature`;
}

const ROUTE = {} as ActivatedRouteSnapshot;

describe('permissionGuard (row 128)', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withXhr()), provideHttpClientTesting()],
    });
  });

  afterEach(() => localStorage.clear());

  function run(permission: (typeof PERMISSIONS)[keyof typeof PERMISSIONS], url = '/settings'): boolean | UrlTree {
    return TestBed.runInInjectionContext(() =>
      permissionGuard(permission)(ROUTE, { url } as RouterStateSnapshot),
    ) as boolean | UrlTree;
  }

  function signIn(role: string): void {
    localStorage.setItem('library.auth.token', fakeJwt(Math.floor(Date.now() / 1000) + 3600));
    localStorage.setItem('library.auth.role', role);
  }

  it('lets a LIBRARIAN into circulation but routes administration to /403', () => {
    signIn('LIBRARIAN');
    TestBed.inject(Router);
    expect(run(PERMISSIONS.circulationLoan, '/loan')).toBe(true);

    const denied = run(PERMISSIONS.settingsManage);
    expect(denied instanceof UrlTree).toBe(true);
    expect((denied as UrlTree).toString()).toBe('/403');
  });

  it('lets an ADMIN into administration screens', () => {
    signIn('ADMIN');
    TestBed.inject(Router);
    expect(run(PERMISSIONS.settingsManage)).toBe(true);
    expect(run(PERMISSIONS.auditView, '/audit')).toBe(true);
  });

  it('redirects signed-out users to /login preserving the attempted URL', () => {
    TestBed.inject(Router);
    const result = run(PERMISSIONS.catalogView, '/book');
    expect(result instanceof UrlTree).toBe(true);
    expect((result as UrlTree).toString()).toBe('/login?returnUrl=%2Fbook');
  });
});
