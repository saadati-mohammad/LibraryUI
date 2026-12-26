import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Permission } from '../security/permissions';
import { AuthService } from '../service/auth.service';
import { PermissionService } from '../service/permission.service';

/**
 * Permission gate factory (row 128): unauthenticated users go to /login with the
 * attempted URL preserved (same contract as the role guards); authenticated
 * users without the permission get the branded /403 page.
 */
export function permissionGuard(permission: Permission): CanActivateFn {
  return (_route, state) => {
    const auth = inject(AuthService);
    const router = inject(Router);
    const permissions = inject(PermissionService);
    if (!auth.isAuthenticated()) {
      return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
    }
    return permissions.has(permission) ? true : router.createUrlTree(['/403']);
  };
}
