import { afterNextRender, Component, computed, inject, ChangeDetectionStrategy, HostListener, signal } from '@angular/core';
import { A11yModule } from '@angular/cdk/a11y';
import { Router, RouterModule } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { AuthService } from '../../../core/service/auth.service';
import { StaffNavigationService } from '../../../core/service/staff-navigation.service';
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

interface OnboardingStep {
  title: string;
  description: string;
  hint: string;
}

interface CommandItem extends NavLink {
  id: string;
  group: string;
  /** Present only for a direct, query-backed search command. */
  query?: string;
  /** A permission-gated action that opens a create form on its owning feature page. */
  intent?: 'createBook' | 'createMember' | 'createLoan';
}

/** Persona/role label for the signed-in operator. */
const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'مدیر سیستم',
  LIBRARIAN: 'کتابدار',
  USER: 'کاربر',
};

@Component({
  selector: 'app-header',
  imports: [FaIconComponent, A11yModule,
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
  readonly navigation = inject(StaffNavigationService);
  readonly shortcutsOpen = signal(false);
  readonly onboardingOpen = signal(false);
  readonly onboardingStep = signal(0);
  readonly whatsNewOpen = signal(false);
  readonly onboardingSteps: OnboardingStep[] = [
    {
      title: 'بخش‌های کتابخانه را سریع پیدا کنید',
      description: 'منوی کناری، بخش‌های کتابخانه، گردش امانت، کاتالوگ و مدیریت را گروه‌بندی می‌کند. در نمایشگر کوچک، همین منو به شکل کشویی باز می‌شود.',
      hint: 'برای باز یا جمع کردن منو از دکمهٔ منو در نوار بالا استفاده کنید.',
    },
    {
      title: 'کارها را با یک میان‌بر شروع کنید',
      description: 'با Ctrl + K یا ⌘ + K فهرست فرمان‌ها باز می‌شود. می‌توانید به یک بخش بروید یا عملیات سریعِ ایجاد کتاب، عضو و امانت را اجرا کنید.',
      hint: 'فهرست فرمان‌ها فقط مسیرها و عملیات‌هایی را نشان می‌دهد که مجوزشان برای حساب شما فعال است.',
    },
    {
      title: 'کتاب و عضو را جست‌وجو کنید',
      description: 'کادر جست‌وجوی بالای صفحه، عبارت شما را به صفحهٔ جست‌وجوی کارکنان می‌فرستد. عبارت جست‌وجو در نشانی صفحه هم حفظ می‌شود تا بتوانید نتیجه را دوباره باز کنید یا به اشتراک بگذارید.',
      hint: 'برای جست‌وجوی سریع‌تر، از Ctrl + K و فرمان جست‌وجو هم استفاده کنید.',
    },
    {
      title: 'ظاهر و اعلان‌ها را کنترل کنید',
      description: 'از نوار بالا می‌توانید پوستهٔ روشن، تیره یا همگام با سیستم را انتخاب کنید و به مرکز اعلان‌ها بروید.',
      hint: 'کلید ? راهنمای میان‌برها را باز می‌کند و Esc پنجره‌های راهنما را می‌بندد.',
    },
  ];
  readonly currentOnboardingStep = computed<OnboardingStep>(
    () => this.onboardingSteps[this.onboardingStep()] ?? this.onboardingSteps[0],
  );
  private onboardingReturnFocus: HTMLElement | null = null;
  private readonly onboardingStorageKey = 'library-ui:onboarding:v1';
  readonly commandPaletteOpen = signal(false);
  readonly commandPaletteQuery = signal('');
  readonly commandPaletteIndex = signal(0);
  private commandPaletteReturnFocus: HTMLElement | null = null;
  /** عبارت کادر جست‌وجوی سراسری هدر. */
  readonly searchQuery = signal('');

  constructor() {
    this.syncNavigationViewport();
    afterNextRender(() => {
      if (this.auth.isAuthenticated() && !this.hasSeenOnboarding()) {
        this.onboardingOpen.set(true);
      }
    });
  }

  /** Match the staff shell's desktop rail breakpoint and keep mobile in drawer mode. */
  @HostListener('window:resize')
  private syncNavigationViewport(): void {
    const desktop = typeof window !== 'undefined' && window.innerWidth >= 1200;
    this.navigation.setViewport(desktop);
  }

  toggleNavigation(): void {
    const openingMobileDrawer = !this.navigation.isDesktop() && !this.navigation.mobileOpen();
    this.navigation.toggle();

    if (openingMobileDrawer && typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        const firstLink = document.querySelector<HTMLElement>('#staff-navigation a[href]');
        const closeButton = document.querySelector<HTMLElement>('#staff-navigation .nav-heading button');
        (firstLink ?? closeButton)?.focus({ preventScroll: true });
      });
    } else if (!this.navigation.isDesktop() && !this.navigation.mobileOpen()) {
      // The toggle itself remains the natural focus target when the drawer closes.
      document.getElementById('staff-nav-toggle')?.focus({ preventScroll: true });
    }
  }

  @HostListener('document:keydown', ['$event'])
  onShortcut(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      if (this.onboardingOpen()) {
        this.closeOnboarding();
        return;
      }
      if (this.commandPaletteOpen()) {
        this.closeCommandPalette();
        return;
      }
      if (this.navigation.mobileOpen()) {
        this.closeNavigation();
        return;
      }
      this.shortcutsOpen.set(false);
      this.whatsNewOpen.set(false);
      return;
    }

    const target = event.target instanceof HTMLElement ? event.target : null;
    if (event.key === '?' && !event.ctrlKey && !event.metaKey && !event.altKey
      && !target?.closest('input, textarea, select, [contenteditable="true"]')) {
      event.preventDefault();
      this.toggleHelpCenter();
      return;
    }

    if ((event.ctrlKey || event.metaKey) && !event.altKey
      && event.key.toLowerCase() === 'k' && this.auth.isAuthenticated()) {
      event.preventDefault();
      if (this.commandPaletteOpen()) this.closeCommandPalette();
      else this.openCommandPalette();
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

  /**
   * Fast, permission-aware route launcher. The same permission-filtered navigation
   * model drives both the drawer and the command palette so hidden routes are not
   * advertised as available actions.
   */
  readonly commandResults = computed<CommandItem[]>(() => {
    const rawQuery = this.commandPaletteQuery().trim();
    const query = normalizePersianSearch(rawQuery).toLocaleLowerCase('fa');
    const quickActions: CommandItem[] = [];
    if (this.permissions.has(PERMISSIONS.catalogEdit)) {
      quickActions.push({
        id: 'quick:create-book', path: '/book', label: 'ایجاد کتاب جدید',
        icon: 'add', group: 'عملیات سریع', intent: 'createBook',
      });
    }
    if (this.permissions.has(PERMISSIONS.membersEdit)) {
      quickActions.push({
        id: 'quick:create-member', path: '/person', label: 'افزودن عضو جدید',
        icon: 'person', group: 'عملیات سریع', intent: 'createMember',
      });
    }
    if (this.permissions.has(PERMISSIONS.circulationLoan)) {
      quickActions.push({
        id: 'quick:create-loan', path: '/loan', label: 'ثبت امانت جدید',
        icon: 'add', group: 'عملیات سریع', intent: 'createLoan',
      });
    }
    const commands: CommandItem[] = [
      ...quickActions,
      ...this.navGroups.flatMap(group => group.links.map(link => ({
        ...link,
        id: link.path,
        group: group.label,
      }))),
    ];

    if (!query) return commands;

    const matches = commands.filter(command => {
      const searchable = normalizePersianSearch(
        `${command.label} ${command.path} ${command.group}`,
      ).toLocaleLowerCase('fa');
      return searchable.includes(query);
    }).slice(0, 20);

    // Keep an explicit search action at the top when the role can use staff search.
    const canSearch = commands.some(command => command.path === '/search');
    if (!canSearch) return matches;

    return [
      {
        id: `search:${query}`,
        path: '/search',
        label: `جست‌وجو برای «${rawQuery}»`,
        icon: 'search',
        group: 'جست‌وجو',
        query: rawQuery,
      },
      ...matches,
    ];
  });

  openCommandPalette(): void {
    if (!this.auth.isAuthenticated()) return;
    this.commandPaletteReturnFocus = typeof document !== 'undefined'
      && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    this.commandPaletteQuery.set('');
    this.commandPaletteIndex.set(0);
    this.commandPaletteOpen.set(true);

    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        document.getElementById('command-palette-input')?.focus({ preventScroll: true });
      });
    }
  }

  closeCommandPalette(restoreFocus = true): void {
    if (!this.commandPaletteOpen()) return;
    this.commandPaletteOpen.set(false);
    this.commandPaletteQuery.set('');
    this.commandPaletteIndex.set(0);
    const target = this.commandPaletteReturnFocus;
    this.commandPaletteReturnFocus = null;
    if (restoreFocus && target?.isConnected && typeof window !== 'undefined') {
      window.requestAnimationFrame(() => target.focus({ preventScroll: true }));
    }
  }

  onCommandPaletteQueryChange(value: string): void {
    this.commandPaletteQuery.set(value);
    this.commandPaletteIndex.set(0);
  }

  onCommandPaletteKeydown(event: KeyboardEvent): void {
    const count = this.commandResults().length;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.closeCommandPalette();
      return;
    }
    if (event.key === 'ArrowDown' && count > 0) {
      event.preventDefault();
      this.commandPaletteIndex.update(index => (index + 1) % count);
      return;
    }
    if (event.key === 'ArrowUp' && count > 0) {
      event.preventDefault();
      this.commandPaletteIndex.update(index => (index - 1 + count) % count);
      return;
    }
    if (event.key === 'Enter' && count > 0) {
      event.preventDefault();
      const command = this.commandResults()[this.commandPaletteIndex()];
      if (command) this.executeCommand(command);
    }
  }

  executeCommand(command: CommandItem): void {
    this.closeCommandPalette(false);

    if (command.intent) {
      const create = {
        createBook: 'book',
        createMember: 'member',
        createLoan: 'loan',
      }[command.intent];
      void this.router.navigate([command.path], { queryParams: { create } });
      return;
    }

    if (command.query !== undefined) {
      void this.router.navigate(['/search'], { queryParams: { q: command.query } });
      return;
    }
    void this.router.navigateByUrl(command.path);
  }

  toggleHelpCenter(): void {
    const nextOpen = !this.shortcutsOpen();
    this.shortcutsOpen.set(nextOpen);
    if (!nextOpen) this.whatsNewOpen.set(false);
  }

  startOnboarding(): void {
    this.onboardingReturnFocus = typeof document !== 'undefined'
      && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    this.shortcutsOpen.set(false);
    this.whatsNewOpen.set(false);
    this.onboardingStep.set(0);
    this.onboardingOpen.set(true);
  }

  previousOnboardingStep(): void {
    this.onboardingStep.update(step => Math.max(0, step - 1));
  }

  nextOnboardingStep(): void {
    if (this.onboardingStep() >= this.onboardingSteps.length - 1) {
      this.closeOnboarding();
      return;
    }
    this.onboardingStep.update(step => Math.min(this.onboardingSteps.length - 1, step + 1));
  }

  closeOnboarding(): void {
    this.onboardingOpen.set(false);
    this.markOnboardingSeen();
    const target = this.onboardingReturnFocus?.isConnected
      ? this.onboardingReturnFocus
      : (typeof document !== 'undefined'
        ? document.getElementById('header-help-toggle')
        : null);
    this.onboardingReturnFocus = null;
    if (target && typeof window !== 'undefined') {
      window.requestAnimationFrame(() => target.focus({ preventScroll: true }));
    }
  }

  private hasSeenOnboarding(): boolean {
    if (typeof window === 'undefined') return true;
    try {
      return window.localStorage.getItem(this.onboardingStorageKey) === 'done';
    } catch {
      // Storage can be disabled by browser privacy settings; do not block the UI with a recurring modal.
      return true;
    }
  }

  private markOnboardingSeen(): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(this.onboardingStorageKey, 'done');
    } catch {
      // The guide remains available from the help center even when storage is unavailable.
    }
  }

  closeNavigation(): void {
    if (this.navigation.isDesktop()) return;
    const focusWasInside = typeof document !== 'undefined'
      && !!document.getElementById('staff-navigation')?.contains(document.activeElement);
    this.navigation.closeMobile();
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
