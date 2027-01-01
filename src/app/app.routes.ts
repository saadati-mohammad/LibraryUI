import { Routes } from '@angular/router';
import { authGuard } from './core/guard/auth.guard';
import { memberGuard } from './core/guard/member.guard';
import { permissionGuard } from './core/guard/permission.guard';
import { unsavedChangesGuard } from './core/guard/unsaved-changes.guard';
import { PERMISSIONS } from './core/security/permissions';

/**
 * Public discovery routes expose only the read-only catalog projection. Staff workflows
 * remain protected by {@link authGuard}; unknown URLs are handled by the not-found route.
 *
 * Staff continue to enter at `/book`; members land at `/account`. The public root is the
 * catalog discovery home and unknown paths render a useful not-found page.
 */
export const routes: Routes = [
  {
    path: '', title: 'خانه — کتابخانه',
    pathMatch: 'full',
    loadComponent: () => import('./features/public-home/public-home.component').then(m => m.PublicHomeComponent),
  },
  {
    path: 'catalog', title: 'فهرست کتاب‌ها — کتابخانه',
    loadComponent: () => import('./features/public-catalog/public-catalog.component').then(m => m.PublicCatalogComponent),
  },
  {
    path: 'categories', title: 'موضوع‌ها — کتابخانه',
    loadComponent: () => import('./features/public-categories/public-categories.component').then(m => m.PublicCategoriesComponent),
  },
  {
    path: 'books/:id', title: 'جزئیات کتاب — کتابخانه',
    loadComponent: () => import('./features/public-book-detail/public-book-detail.component').then(m => m.PublicBookDetailComponent),
  },
  {
    path: 'login', title: 'ورود — کتابخانه',
    loadComponent: () => import('./features/login/login.component').then(m => m.LoginComponent),
  },
  {
    path: 'forgot-password', title: 'بازیابی گذرواژه — کتابخانه',
    loadComponent: () => import('./features/password-recovery/forgot-password.component').then(m => m.ForgotPasswordComponent),
  },
  {
    path: 'reset-password', title: 'تغییر گذرواژه — کتابخانه',
    loadComponent: () => import('./features/password-recovery/reset-password.component').then(m => m.ResetPasswordComponent),
  },
  { path: 'verify-email', title: 'تأیید ایمیل — کتابخانه', data: { invitation: false }, loadComponent: () => import('./features/identity/identity-action.component').then(m => m.IdentityActionComponent) },
  { path: 'accept-invitation', title: 'پذیرش دعوت — کتابخانه', data: { invitation: true }, loadComponent: () => import('./features/identity/identity-action.component').then(m => m.IdentityActionComponent) },
  { path: 'about', title: 'دربارهٔ کتابخانه — کتابخانه', data: { staticPage: 'about' }, loadComponent: () => import('./features/static-pages/static-pages.component').then(m => m.StaticPagesComponent) },
  { path: 'hours', title: 'ساعات کاری — کتابخانه', data: { staticPage: 'hours' }, loadComponent: () => import('./features/static-pages/static-pages.component').then(m => m.StaticPagesComponent) },
  { path: 'contact', title: 'تماس با کتابخانه — کتابخانه', data: { staticPage: 'contact' }, loadComponent: () => import('./features/static-pages/static-pages.component').then(m => m.StaticPagesComponent) },
  { path: 'rules', title: 'قوانین استفاده — کتابخانه', data: { staticPage: 'rules' }, loadComponent: () => import('./features/static-pages/static-pages.component').then(m => m.StaticPagesComponent) },
  { path: 'faq', title: 'پرسش‌های متداول — کتابخانه', data: { staticPage: 'faq' }, loadComponent: () => import('./features/static-pages/static-pages.component').then(m => m.StaticPagesComponent) },
  { path: 'privacy', title: 'حریم خصوصی — کتابخانه', data: { staticPage: 'privacy' }, loadComponent: () => import('./features/static-pages/static-pages.component').then(m => m.StaticPagesComponent) },
  { path: 'accessibility', title: 'بیانیهٔ دسترس‌پذیری — کتابخانه', data: { staticPage: 'accessibility' }, loadComponent: () => import('./features/static-pages/static-pages.component').then(m => m.StaticPagesComponent) },
  { path: 'messages', title: 'پیام‌ها — کتابخانه', canActivate: [authGuard], loadComponent: () => import('./features/messages/messages.component').then(m => m.MessagesComponent) },
  { path: 'notifications', title: 'اعلان‌ها — کتابخانه', canActivate: [authGuard], loadComponent: () => import('./features/notifications/notifications.component').then(m => m.NotificationsComponent) },
  { path: 'fines', title: 'جریمه‌ها — کتابخانه', canActivate: [permissionGuard(PERMISSIONS.financeView)], loadComponent: () => import('./features/fines/fines.component').then(m => m.FinesComponent) },
  { path: 'reports', title: 'گزارش‌ها — کتابخانه', canActivate: [permissionGuard(PERMISSIONS.reportsView)], loadComponent: () => import('./features/reports/reports.component').then(m => m.ReportsComponent) },
  { path: 'cash-fund', title: 'صندوق نقدی — کتابخانه', canActivate: [permissionGuard(PERMISSIONS.financeManage)], loadComponent: () => import('./features/cash-fund/cash-fund.component').then(m => m.CashFundComponent) },
  { path: 'search', title: 'جست‌وجوی کارکنان — کتابخانه', canActivate: [permissionGuard(PERMISSIONS.catalogView)], loadComponent: () => import('./features/search/search.component').then(m => m.SearchComponent) },
  { path: 'membership-plans', title: 'طرح‌های عضویت — کتابخانه', canActivate: [permissionGuard(PERMISSIONS.plansManage)], loadComponent: () => import('./features/membership-plans/membership-plans.component').then(m => m.MembershipPlansComponent) },
  { path: 'settings', title: 'تنظیمات — کتابخانه', canActivate: [permissionGuard(PERMISSIONS.settingsManage)], loadComponent: () => import('./features/settings/settings.component').then(m => m.SettingsComponent) },
  { path: 'audit', title: 'ممیزی — کتابخانه', canActivate: [permissionGuard(PERMISSIONS.auditView)], loadComponent: () => import('./features/audit/audit.component').then(m => m.AuditComponent) },
  { path: 'security-overview', title: 'نمای امنیت و لایسنس — کتابخانه', canActivate: [permissionGuard(PERMISSIONS.auditView)], loadComponent: () => import('./features/security-overview/security-overview.component').then(m => m.SecurityOverviewComponent) },
  { path: 'migration-preview', title: 'پیش‌نمایش مهاجرت — کتابخانه', canActivate: [permissionGuard(PERMISSIONS.settingsManage)], loadComponent: () => import('./features/migration-preview/migration-preview.component').then(m => m.MigrationPreviewComponent) },
  { path: 'collection-register', title: 'دفتر ثبت مجموعه — کتابخانه', canActivate: [permissionGuard(PERMISSIONS.auditView)], loadComponent: () => import('./features/collection-register/collection-register.component').then(m => m.CollectionRegisterComponent) },
  { path: 'library-configuration', title: 'شعب و تعطیلات — کتابخانه', canActivate: [permissionGuard(PERMISSIONS.settingsManage)], loadComponent: () => import('./features/library-configuration/library-configuration.component').then(m => m.LibraryConfigurationComponent) },
  { path: 'history/:type/:id', title: 'تاریخچه — کتابخانه', canActivate: [permissionGuard(PERMISSIONS.historyView)], loadComponent: () => import('./features/history/history.component').then(m => m.HistoryComponent) },
  { path: 'book/:id/authorities', title: 'پدیدآورندگان و موضوع‌های کتاب — کتابخانه', canActivate: [permissionGuard(PERMISSIONS.catalogEdit)], loadComponent: () => import('./features/book-authorities/book-authorities.component').then(m => m.BookAuthoritiesComponent) },
  { path: 'catalog-authorities', title: 'ساختار کاتالوگ — کتابخانه', canActivate: [permissionGuard(PERMISSIONS.catalogEdit)], loadComponent: () => import('./features/catalog-authorities/catalog-authorities.component').then(m => m.CatalogAuthoritiesComponent) },
  { path: 'inventory', title: 'انبارگردانی — کتابخانه', canActivate: [permissionGuard(PERMISSIONS.inventoryManage)], loadComponent: () => import('./features/inventory/inventory.component').then(m => m.InventoryComponent) },
  {
    path: 'phone-scan', title: 'اسکن با تلفن — کتابخانه',
    loadComponent: () => import('./features/phone-scanner/phone-scanner.component').then(m => m.PhoneScannerComponent),
  },
  {
    path: 'register', title: 'عضویت — کتابخانه',
    loadComponent: () => import('./features/register/register.component').then(m => m.RegisterComponent),
  },
  {
    path: 'account', title: 'حساب عضو — کتابخانه',
    canActivate: [authGuard, memberGuard],
    loadComponent: () => import('./features/member-account/member-account.component').then(m => m.MemberAccountComponent),
  },
  {
    path: 'dashboard', title: 'داشبورد — کتابخانه',
    canActivate: [permissionGuard(PERMISSIONS.catalogView)],
    loadComponent: () =>
      import('./features/dashboard/dashboard.component').then(m => m.DashboardComponent),
  },
  {
    path: 'book', title: 'مدیریت کتاب‌ها — کتابخانه',
    canActivate: [permissionGuard(PERMISSIONS.catalogView)],
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./features/book/book.component').then(m => m.BookComponent),
  },
  {
    path: 'works', title: 'مدیریت آثار — کتابخانه',
    canActivate: [permissionGuard(PERMISSIONS.catalogView)],
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./features/works/works.component').then(m => m.WorksComponent),
  },
  {
    path: 'book/:id/items', title: 'نسخه‌های کتاب — کتابخانه',
    canActivate: [permissionGuard(PERMISSIONS.catalogView)],
    loadComponent: () => import('./features/book-items/book-items.component').then(m => m.BookItemsComponent),
  },
  { path: 'person/:id/summary', title: 'خلاصه عضو — کتابخانه', canActivate: [permissionGuard(PERMISSIONS.membersView)], loadComponent: () => import('./features/member-summary/member-summary.component').then(m => m.MemberSummaryComponent) },
  {
    path: 'person', title: 'اعضا — کتابخانه',
    canActivate: [permissionGuard(PERMISSIONS.membersView)],
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./features/person/person.component').then(m => m.PersonComponent),
  },
  {
    path: 'staff-accounts', title: 'حساب‌های کارکنان — کتابخانه',
    canActivate: [permissionGuard(PERMISSIONS.staffManage)],
    loadComponent: () => import('./features/staff-accounts/staff-accounts.component').then(m => m.StaffAccountsComponent),
  },
  {
    path: 'input-devices', title: 'دستگاه‌های ورودی — کتابخانه',
    canActivate: [permissionGuard(PERMISSIONS.devicesManage)],
    loadComponent: () => import('./features/input-devices/input-devices.component').then(m => m.InputDevicesComponent),
  },
  {
    path: 'loan', title: 'امانت‌ها — کتابخانه',
    canActivate: [permissionGuard(PERMISSIONS.circulationLoan)],
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./features/loan/loan.component').then(m => m.LoanComponent),
  },
  {
    path: 'reservation', title: 'رزروها — کتابخانه',
    canActivate: [permissionGuard(PERMISSIONS.circulationLoan)],
    loadComponent: () =>
      import('./features/reservation/reservation.component').then(m => m.ReservationComponent),
  },
  {
    path: '403', title: 'دسترسی غیرمجاز — کتابخانه',
    loadComponent: () => import('./shared/component/error-pages/error-pages.component').then(m => m.ForbiddenComponent),
  },
  {
    path: '500', title: 'خطای غیرمنتظره — کتابخانه',
    loadComponent: () => import('./shared/component/error-pages/error-pages.component').then(m => m.ServerErrorComponent),
  },
  {
    path: 'offline', title: 'اتصال برقرار نیست — کتابخانه',
    loadComponent: () => import('./shared/component/error-pages/error-pages.component').then(m => m.OfflineComponent),
  },
  {
    path: '**', title: 'صفحه پیدا نشد — کتابخانه',
    loadComponent: () => import('./shared/component/page-not-found/page-not-found.component').then(m => m.PageNotFoundComponent),
  },
];
