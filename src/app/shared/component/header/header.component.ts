import { Component, computed, inject, ChangeDetectionStrategy, HostListener, signal } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { AuthService } from '../../../core/service/auth.service';
import { NotificationCounterService } from '../../../core/service/notification-counter.service';
import { ThemeChoice, ThemeService } from '../../../core/service/theme.service';
import { PermissionService } from '../../../core/service/permission.service';
import { PERMISSIONS, Permission } from '../../../core/security/permissions';
import { normalizePersianSearch } from '../../../core/util/persian-text.util';
import { FaIconComponent } from '../../../ui/icon/icon.component';

interface NavLink {
  path: string;
  label: string;
  icon: string;
  /** Row 128: link is shown only when the signed-in role holds this permission. */
  permission?: Permission;
}

/** Persona/role label for the signed-in operator. */
const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'مدیر سیستم',
  LIBRARIAN: 'کتابدار',
  USER: 'کاربر',
};

@Component({
  selector: 'app-header',
  imports: [FaIconComponent, 
    RouterModule,
    MatToolbarModule,
    MatButtonModule,
    MatMenuModule,
    MatTooltipModule,
  ],
  templateUrl: './header.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './header.component.css',
})
export class HeaderComponent {
  private readonly auth = inject(AuthService);
  private readonly themeService = inject(ThemeService);
  private readonly permissions = inject(PermissionService);
  private readonly router = inject(Router);
  /**
   * شمارندهٔ اعلان‌ها اکنون در `NotificationCounterService` می‌نشیند (ردیف ۱۸۱):
   * پاسخ‌های معوق لغو می‌شوند و خطا/۴۰۱ هرگز به‌جای «نامشخص»، صفر نمایش داده نمی‌شود.
   */
  readonly unread = inject(NotificationCounterService).unread;
  readonly navigationOpen = signal(false);
  readonly shortcutsOpen = signal(false);
  /** عبارت کادر جست‌وجوی سراسری هدر. */
  readonly searchQuery = signal('');

  @HostListener('document:keydown', ['$event'])
  onShortcut(event: KeyboardEvent): void {
    if (event.key === 'Escape') { if (this.navigationOpen()) this.closeNavigation(); this.shortcutsOpen.set(false); return; }
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (event.key === '?' && !event.ctrlKey && !event.metaKey && !event.altKey && !target?.closest('input, textarea, select, [contenteditable="true"]')) { event.preventDefault(); this.shortcutsOpen.update(open => !open); return; }
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k' && this.auth.isAuthenticated()) {
      event.preventDefault();
      // اگر کادر جست‌وجوی هدر در دسترس است فوکوس به آن می‌رود؛ وگرنه صفحهٔ جست‌وجو باز می‌شود.
      const searchInput = document.getElementById('header-global-search');
      if (searchInput instanceof HTMLInputElement) {
        searchInput.focus();
        searchInput.select();
        return;
      }
      void this.router.navigate(['/search']);
    }
  }

  /** ارسال کادر جست‌وجوی هدر به صفحهٔ جست‌وجو با `q` در URL. */
  submitSearch(): void {
    const q = normalizePersianSearch(this.searchQuery());
    this.searchQuery.set(q);
    void this.router.navigate(['/search'], q ? { queryParams: { q } } : {});
  }

  /** Signed-in operator name, shown in the toolbar. */
  readonly userName = this.auth.username;
  readonly userRole = this.auth.role;
  readonly roleLabel = computed(() => {
    const role = this.userRole();
    return role ? (ROLE_LABELS[role.toUpperCase()] ?? role) : 'کاربر';
  });

  readonly theme = toSignal(this.themeService.currentTheme$, {
    initialValue: this.themeService.currentTheme,
  });
  readonly themeChoice = toSignal(this.themeService.choice$, { initialValue: this.themeService.choice });
  readonly isDark = computed(() => this.theme() === 'dark');
  readonly themeToggleLabel = computed(() =>
    this.isDark() ? 'تغییر به پوسته روشن' : 'تغییر به پوسته تیره',
  );

  readonly staffGroups: { label: string; links: NavLink[] }[] = [
    { label: 'کتابخانه', links: [
      {path:'/dashboard',permission:PERMISSIONS.catalogView,label:'داشبورد',icon:'dashboard'}, {path:'/search',permission:PERMISSIONS.catalogView,label:'جست‌وجو',icon:'search'},
      {path:'/messages',permission:PERMISSIONS.messagesUse,label:'پیام‌ها',icon:'mail'}, {path:'/notifications',permission:PERMISSIONS.messagesUse,label:'اعلان‌ها',icon:'notifications'}] },
    { label: 'گردش امانت', links: [
      {path:'/loan',permission:PERMISSIONS.circulationLoan,label:'امانت‌ها',icon:'assignment_return'}, {path:'/reservation',permission:PERMISSIONS.circulationLoan,label:'رزروها',icon:'event_available'},
      {path:'/fines',permission:PERMISSIONS.financeView,label:'جریمه‌ها',icon:'payments'}, {path:'/cash-fund',permission:PERMISSIONS.financeManage,label:'صندوق نقدی',icon:'payments'}, {path:'/reports',permission:PERMISSIONS.reportsView,label:'گزارش‌ها',icon:'assessment'}] },
    { label: 'کاتالوگ و اعضا', links: [
      {path:'/book',permission:PERMISSIONS.catalogView,label:'کتاب‌ها',icon:'menu_book'}, {path:'/works',permission:PERMISSIONS.catalogView,label:'آثار',icon:'auto_stories'},
      {path:'/catalog-authorities',permission:PERMISSIONS.catalogEdit,label:'ساختار کاتالوگ',icon:'library_books'}, {path:'/person',permission:PERMISSIONS.membersView,label:'اعضا',icon:'groups'}] },
  ];
  readonly adminGroup = {label:'مدیریت', links: [
    {path:'/membership-plans',permission:PERMISSIONS.plansManage,label:'طرح‌های عضویت',icon:'badge'}, {path:'/settings',permission:PERMISSIONS.settingsManage,label:'تنظیمات',icon:'settings'},
    {path:'/security-overview',permission:PERMISSIONS.auditView,label:'امنیت و لایسنس',icon:'security'}, {path:'/migration-preview',permission:PERMISSIONS.settingsManage,label:'پیش‌نمایش مهاجرت',icon:'upload_file'},
    {path:'/collection-register',permission:PERMISSIONS.auditView,label:'دفتر مجموعه',icon:'library_add'}, {path:'/library-configuration',permission:PERMISSIONS.settingsManage,label:'شعب و تعطیلات',icon:'apartment'},
    {path:'/audit',permission:PERMISSIONS.auditView,label:'ممیزی',icon:'history'}, {path:'/inventory',permission:PERMISSIONS.inventoryManage,label:'انبارگردانی',icon:'inventory_2'},
    {path:'/staff-accounts',permission:PERMISSIONS.staffManage,label:'حساب‌های کارکنان',icon:'manage_accounts'}, {path:'/input-devices',permission:PERMISSIONS.devicesManage,label:'دستگاه‌های ورودی',icon:'devices'},
  ]};
  get navGroups(): {label: string; links: NavLink[]}[] {
    // Row 128: menu visibility follows effective permissions, not raw role checks;
    // groups left empty by filtering are dropped entirely.
    return [...this.staffGroups, this.adminGroup]
      .map(group => ({ label: group.label, links: group.links.filter(link => !link.permission || this.permissions.has(link.permission)) }))
      .filter(group => group.links.length > 0);
  }
  closeNavigation(): void {
    const focusWasInside = typeof document !== 'undefined' && !!document.getElementById('staff-navigation')?.contains(document.activeElement);
    this.navigationOpen.set(false);
    if (focusWasInside) document.getElementById('staff-nav-toggle')?.focus();
  }

  setTheme(choice: ThemeChoice): void { this.themeService.setTheme(choice); }

  toggleTheme(): void {
    this.themeService.toggleTheme();
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
