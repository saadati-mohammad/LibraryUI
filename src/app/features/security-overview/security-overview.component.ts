import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/util/api-error.util';

interface Roles { roles: string[]; defaultPermissions: Record<string, string[]>; }
interface RolePermission { id: number; roleName: string; permissionKey: string; }
interface LicenseStatus { enabled: boolean; configured: boolean; expired: boolean; valid: boolean; readOnlyMode: boolean; }
@Component({ selector: 'app-security-overview', changeDetection: ChangeDetectionStrategy.Eager, templateUrl: './security-overview.component.html', styleUrl: '../admin/admin-page.css' })
export class SecurityOverviewComponent implements OnInit {
  private readonly http = inject(HttpClient); private readonly destroy = inject(DestroyRef); private readonly base = `${environment.apiUrl}/admin`;
  roles: Roles | null = null; permissions: RolePermission[] = []; license: LicenseStatus | null = null;
  rolesLoading = false; permissionsLoading = false; licenseLoading = false; rolesError = ''; permissionsError = ''; licenseError = '';
  ngOnInit(): void { this.loadRoles(); this.loadPermissions(); this.loadLicense(); }
  loadRoles(): void { if (this.rolesLoading) return; this.rolesLoading = true; this.rolesError = ''; this.http.get<Roles>(`${this.base}/roles`).pipe(takeUntilDestroyed(this.destroy)).subscribe({ next: value => { this.roles = value; this.rolesLoading = false; }, error: error => { this.rolesLoading = false; this.rolesError = apiErrorMessage(error, 'نقش‌ها دریافت نشدند.'); } }); }
  loadPermissions(): void { if (this.permissionsLoading) return; this.permissionsLoading = true; this.permissionsError = ''; this.http.get<RolePermission[]>(`${this.base}/role-permissions`).pipe(takeUntilDestroyed(this.destroy)).subscribe({ next: value => { this.permissions = value; this.permissionsLoading = false; }, error: error => { this.permissionsLoading = false; this.permissionsError = apiErrorMessage(error, 'مجوزهای ثبت‌شده دریافت نشدند.'); } }); }
  loadLicense(): void { if (this.licenseLoading) return; this.licenseLoading = true; this.licenseError = ''; this.http.get<LicenseStatus>(`${this.base}/license`).pipe(takeUntilDestroyed(this.destroy)).subscribe({ next: value => { this.license = value; this.licenseLoading = false; }, error: error => { this.licenseLoading = false; this.licenseError = apiErrorMessage(error, 'وضعیت لایسنس دریافت نشد.'); } }); }
  assigned(role: string): RolePermission[] { return this.permissions.filter(item => item.roleName === role); }
}
