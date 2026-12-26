import { Injectable, computed, inject } from '@angular/core';
import { Permission, permissionsForRole } from '../security/permissions';
import { AuthService } from './auth.service';

/** Reactive view of the signed-in user's effective permissions (row 128). */
@Injectable({ providedIn: 'root' })
export class PermissionService {
  private readonly auth = inject(AuthService);

  readonly permissions = computed<readonly Permission[]>(() => permissionsForRole(this.auth.role()));

  has(permission: Permission): boolean {
    return this.permissions().includes(permission);
  }
}
