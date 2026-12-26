import { PERMISSIONS, permissionsForRole, roleHasPermission } from './permissions';

describe('permissions model (row 128)', () => {
  it('grants ADMIN every permission', () => {
    const granted = permissionsForRole('ADMIN');
    for (const permission of Object.values(PERMISSIONS)) {
      expect(granted).toContain(permission);
    }
  });

  it('grants LIBRARIAN circulation/catalog work but not administration', () => {
    expect(roleHasPermission('LIBRARIAN', PERMISSIONS.circulationLoan)).toBe(true);
    expect(roleHasPermission('LIBRARIAN', PERMISSIONS.catalogEdit)).toBe(true);
    expect(roleHasPermission('LIBRARIAN', PERMISSIONS.financeManage)).toBe(true);
    expect(roleHasPermission('LIBRARIAN', PERMISSIONS.settingsManage)).toBe(false);
    expect(roleHasPermission('LIBRARIAN', PERMISSIONS.staffManage)).toBe(false);
    expect(roleHasPermission('LIBRARIAN', PERMISSIONS.auditView)).toBe(false);
    expect(roleHasPermission('LIBRARIAN', PERMISSIONS.inventoryManage)).toBe(false);
    expect(roleHasPermission('LIBRARIAN', PERMISSIONS.devicesManage)).toBe(false);
  });

  it('grants nothing to MEMBER, unknown or signed-out roles', () => {
    expect(permissionsForRole('MEMBER')).toEqual([]);
    expect(permissionsForRole(null)).toEqual([]);
    expect(permissionsForRole(undefined)).toEqual([]);
    expect(roleHasPermission('member', PERMISSIONS.catalogView)).toBe(false);
  });

  it('normalizes role casing from the server payload', () => {
    expect(roleHasPermission('admin', PERMISSIONS.auditView)).toBe(true);
    expect(roleHasPermission('Librarian', PERMISSIONS.membersEdit)).toBe(true);
  });
});
