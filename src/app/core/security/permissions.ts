/**
 * Frontend permission model (rows 128, 163).
 *
 * Roles come from the server login response; this module maps each role to the
 * capabilities the UI exposes. It is a client-side convenience only — the API
 * remains the authority (checklist rows 16 and 176 track server enforcement).
 */
export const PERMISSIONS = {
  catalogView: 'catalog.view',
  catalogEdit: 'catalog.edit',
  circulationLoan: 'circulation.loan',
  circulationReturn: 'circulation.return',
  membersView: 'members.view',
  membersEdit: 'members.edit',
  financeView: 'finance.view',
  financeManage: 'finance.manage',
  reportsView: 'reports.view',
  inventoryManage: 'inventory.manage',
  devicesManage: 'devices.manage',
  historyView: 'history.view',
  messagesUse: 'messages.use',
  plansManage: 'plans.manage',
  settingsManage: 'settings.manage',
  auditView: 'audit.view',
  staffManage: 'staff.manage',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const PERMISSION_LABELS: Record<Permission, string> = {
  'catalog.view': 'مشاهدهٔ فهرست و مشخصات کتاب',
  'catalog.edit': 'ایجاد و ویرایش کتاب و ساختار کاتالوگ',
  'circulation.loan': 'ثبت امانت و رزرو',
  'circulation.return': 'بازگشت و تمدید امانت',
  'members.view': 'مشاهدهٔ اعضا',
  'members.edit': 'ایجاد و ویرایش عضو',
  'finance.view': 'مشاهدهٔ جریمه‌ها و پرداخت‌ها',
  'finance.manage': 'ثبت پرداخت و بخشودن جریمه',
  'reports.view': 'مشاهدهٔ گزارش‌های کتابخانه',
  'inventory.manage': 'انبارگردانی',
  'devices.manage': 'مدیریت دستگاه‌های ورودی و سیاست اسکن',
  'history.view': 'مشاهدهٔ تاریخچهٔ رکوردها',
  'messages.use': 'پیام‌ها و اعلان‌ها',
  'plans.manage': 'مدیریت طرح‌های عضویت',
  'settings.manage': 'مدیریت تنظیمات و پیکربندی کتابخانه',
  'audit.view': 'مشاهدهٔ ممیزی و نمای امنیت',
  'staff.manage': 'مدیریت حساب‌های کارکنان',
};

const ALL_PERMISSIONS: readonly Permission[] = Object.values(PERMISSIONS);

const LIBRARIAN_PERMISSIONS: readonly Permission[] = [
  PERMISSIONS.catalogView,
  PERMISSIONS.catalogEdit,
  PERMISSIONS.circulationLoan,
  PERMISSIONS.circulationReturn,
  PERMISSIONS.membersView,
  PERMISSIONS.membersEdit,
  PERMISSIONS.financeView,
  PERMISSIONS.financeManage,
  PERMISSIONS.reportsView,
  PERMISSIONS.historyView,
  PERMISSIONS.messagesUse,
];

/** Effective permissions for a server role string (`ADMIN` / `LIBRARIAN` / `MEMBER`). */
export function permissionsForRole(role: string | null | undefined): readonly Permission[] {
  switch (role?.toUpperCase()) {
    case 'ADMIN':
      return ALL_PERMISSIONS;
    case 'LIBRARIAN':
      return LIBRARIAN_PERMISSIONS;
    default:
      return [];
  }
}

export function roleHasPermission(role: string | null | undefined, permission: Permission): boolean {
  return permissionsForRole(role).includes(permission);
}

export function permissionLabel(permission: Permission): string {
  return PERMISSION_LABELS[permission];
}
