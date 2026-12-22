import { Component, computed, inject, ChangeDetectionStrategy, DestroyRef, HostListener, signal } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { toSignal, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { HttpClient } from '@angular/common/http';
import { catchError, of, switchMap, timer } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/service/auth.service';
import { ThemeChoice, ThemeService } from '../../../core/service/theme.service';
import { normalizePersianSearch } from '../../../core/util/persian-text.util';

interface NavLink {
  path: string;
  label: string;
  icon: string;
}

/** Persona/role label for the signed-in operator. */
const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'مدیر سیستم',
  LIBRARIAN: 'کتابدار',
  USER: 'کاربر',
};

@Component({
  selector: 'app-header',
  imports: [
    RouterModule,
    MatToolbarModule,
    MatButtonModule,
    MatIconModule,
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
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly destroy = inject(DestroyRef);
  readonly unread = signal<number | null>(null);
  readonly navigationOpen = signal(false);
  readonly shortcutsOpen = signal(false);
  /** عبارت کادر جست‌وجوی سراسری هدر. */
  readonly searchQuery = signal('');

  constructor() {
    timer(0, 60000).pipe(
      switchMap(() => this.auth.isAuthenticated()
        ? this.http.get<{ count: number }>(`${environment.apiUrl}/notifications/unread-count`).pipe(catchError(() => of(null)))
        : of(null)),
      takeUntilDestroyed(this.destroy),
    ).subscribe(result => this.unread.set(result?.count ?? null));
  }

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
      {path:'/dashboard',label:'داشبورد',icon:'dashboard'}, {path:'/search',label:'جست‌وجو',icon:'search'},
      {path:'/messages',label:'پیام‌ها',icon:'mail'}, {path:'/notifications',label:'اعلان‌ها',icon:'notifications'}] },
    { label: 'گردش امانت', links: [
      {path:'/loan',label:'امانت‌ها',icon:'assignment_return'}, {path:'/reservation',label:'رزروها',icon:'event_available'},
      {path:'/fines',label:'جریمه‌ها',icon:'payments'}, {path:'/reports',label:'گزارش‌ها',icon:'assessment'}] },
    { label: 'کاتالوگ و اعضا', links: [
      {path:'/book',label:'کتاب‌ها',icon:'menu_book'}, {path:'/works',label:'آثار',icon:'auto_stories'},
      {path:'/catalog-authorities',label:'ساختار کاتالوگ',icon:'library_books'}, {path:'/person',label:'اعضا',icon:'groups'}] },
  ];
  readonly adminGroup = {label:'مدیریت', links: [
    {path:'/membership-plans',label:'طرح‌های عضویت',icon:'badge'}, {path:'/settings',label:'تنظیمات',icon:'settings'},
    {path:'/security-overview',label:'امنیت و لایسنس',icon:'security'}, {path:'/migration-preview',label:'پیش‌نمایش مهاجرت',icon:'upload_file'},
    {path:'/collection-register',label:'دفتر مجموعه',icon:'library_add'}, {path:'/library-configuration',label:'شعب و تعطیلات',icon:'apartment'},
    {path:'/audit',label:'ممیزی',icon:'history'}, {path:'/inventory',label:'انبارگردانی',icon:'inventory_2'},
    {path:'/staff-accounts',label:'حساب‌های کارکنان',icon:'manage_accounts'}, {path:'/input-devices',label:'دستگاه‌های ورودی',icon:'devices'},
  ]};
  get navGroups(): {label: string; links: NavLink[]}[] {
    return this.auth.role()?.toUpperCase() === 'ADMIN' ? [...this.staffGroups, this.adminGroup] : this.staffGroups;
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
