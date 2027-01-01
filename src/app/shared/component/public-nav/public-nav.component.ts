import { ChangeDetectionStrategy, Component, HostListener, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../../core/service/auth.service';
import { toSignal } from '@angular/core/rxjs-interop';
import { ThemeChoice, ThemeService } from '../../../core/service/theme.service';

@Component({
  selector: 'app-public-nav',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <header class="public-header" [class.compact]="compact()">
      <a class="brand" routerLink="/" aria-label="صفحهٔ اصلی کتابخانه">
        <span class="brand-mark" aria-hidden="true">ک</span>
        <span class="brand-text">کتابخانه</span>
      </a>
      <!-- ردیف ۱۱۶ — جست‌وجوی همیشه در دسترس -->
      <form class="header-search" role="search" (submit)="$event.preventDefault(); submitSearch(searchInput.value)">
        <label class="visually-hidden" for="headerSearch">جست‌وجوی کتاب‌ها</label>
        <input #searchInput id="headerSearch" type="search" placeholder="جست‌جوی کتاب…" autocomplete="off">
        <button type="submit">جست‌وجو</button>
      </form>
      <button class="menu-toggle" type="button" [attr.aria-expanded]="menuOpen()"
        aria-controls="public-navigation" (click)="menuOpen.update(value => !value)">
        <span aria-hidden="true">☰</span><span>{{ menuOpen() ? 'بستن منو' : 'باز کردن منو' }}</span>
      </button>
      <nav id="public-navigation" class="public-links" [class.open]="menuOpen()" aria-label="ناوبری عمومی">
        <a routerLink="/" routerLinkActive="current" [routerLinkActiveOptions]="{ exact: true }" (click)="close()">خانه</a>
        <a routerLink="/catalog" routerLinkActive="current" (click)="close()">فهرست کتاب‌ها</a>
        <a routerLink="/categories" routerLinkActive="current" (click)="close()">موضوع‌ها</a>
        <label class="theme-choice">
          <span class="visually-hidden">انتخاب پوسته</span>
          <select aria-label="انتخاب پوسته" [value]="themeChoice()" (change)="setTheme($any($event.target).value)">
            <option value="system">پوستهٔ سیستم</option>
            <option value="light">روشن</option>
            <option value="dark">تیره</option>
          </select>
        </label>
        @if (auth.isAuthenticated()) {
          <!-- ردیف ۱۱۶ — منوی آواتار بعد از ورود -->
          <div class="user-menu">
            <button type="button" class="avatar-toggle" [attr.aria-expanded]="userMenuOpen()"
              aria-controls="user-menu-panel" (click)="userMenuOpen.update(value => !value)">
              <span class="avatar" aria-hidden="true">{{ avatarInitials() }}</span>
              <span class="visually-hidden">منوی کاربر {{ auth.username() }}</span>
            </button>
            @if (userMenuOpen()) {
              <div class="user-panel" id="user-menu-panel">
                <p class="user-name">{{ auth.username() }}</p>
                <p class="user-role">{{ roleLabel() }}</p>
                <a [routerLink]="accountRoute()" (click)="close()">حساب کاربری</a>
                <button type="button" class="logout" (click)="logout()">خروج</button>
              </div>
            }
          </div>
        } @else {
          <a class="join-link" routerLink="/register" (click)="close()">عضویت</a>
          <a class="login-link" routerLink="/login" (click)="close()">ورود اعضا</a>
        }
      </nav>
    </header>
  `,
  styles: [`
    :host{display:block;position:sticky;top:0;z-index:50;background:color-mix(in srgb, var(--app-surface) 94%, transparent);backdrop-filter:blur(10px);box-shadow:0 1px 0 rgb(18 55 47 / .08)}
    .public-header{max-width:1200px;margin:auto;min-height:76px;padding:12px 24px;display:flex;align-items:center;justify-content:space-between;gap:24px;transition:min-height .18s ease,padding .18s ease}
    .public-header.compact{min-height:56px;padding-block:6px}
    .public-header.compact .brand-mark{width:34px;height:34px;font-size:1.1rem}
    .header-search{display:flex;align-items:center;gap:6px;flex:1;max-width:340px}
    .header-search input{width:100%;min-height:42px;padding:8px 12px;border:1px solid var(--app-brand-300);border-radius:10px;background:var(--app-surface);color:var(--app-brand-text);font:inherit}
    .header-search input:focus-visible{outline:3px solid var(--app-brand-300);outline-offset:1px}
    .header-search button{min-height:42px;padding:8px 14px;border:0;border-radius:10px;background:var(--app-brand-primary);color:var(--app-on-brand);font:inherit;font-weight:700;cursor:pointer}
    .theme-choice select{min-height:42px;max-width:150px;padding:8px 10px;border:1px solid var(--app-brand-300);border-radius:10px;background:var(--app-surface);color:var(--app-brand-text);font:inherit;cursor:pointer}
    .theme-choice select:focus-visible{outline:3px solid var(--app-brand-300);outline-offset:2px}
    .user-menu{position:relative}
    .avatar-toggle{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border:0;border-radius:50%;background:var(--app-success-bg);cursor:pointer;padding:0}
    .avatar{display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:var(--app-brand-primary);color:var(--app-on-brand);font-weight:800}
    .user-panel{position:absolute;inset-inline-end:0;top:calc(100% + 8px);min-width:210px;background:var(--app-surface);border:1px solid var(--app-light-border-color);border-radius:12px;box-shadow:0 14px 34px rgb(18 55 47 / .16);padding:10px;display:flex;flex-direction:column;gap:6px;z-index:60}
    .user-panel p{margin:0}
    .user-name{font-weight:800;color:var(--app-brand-text)}
    .user-role{font-size:.82rem;color:var(--app-text-muted)}
    .user-panel a,.user-panel .logout{padding:9px 10px;border-radius:9px;text-decoration:none;font:inherit;font-weight:600;cursor:pointer;text-align:start;border:0}
    .user-panel a{color:var(--app-brand-link);background:var(--app-success-bg)}
    .user-panel .logout{color:var(--app-danger-text);background:var(--app-danger-bg)}
    .join-link{border:2px solid var(--app-brand-primary) !important;color:var(--app-brand-link) !important}
    @media (prefers-reduced-motion: reduce){.public-header{transition:none}}
    .brand{display:inline-flex;align-items:center;gap:10px;text-decoration:none;color:var(--app-brand-text);font-size:1.25rem;font-weight:800}.brand-mark{display:grid;place-items:center;width:42px;height:42px;border-radius:14px;background:var(--app-brand-primary);color:var(--app-on-brand);font-size:1.35rem}
    .public-links{display:flex;align-items:center;gap:8px}.public-links a{padding:10px 14px;border-radius:10px;text-decoration:none;color:var(--app-brand-text);font-weight:600}.public-links a:hover,.public-links a.current{background:var(--app-success-bg);color:var(--app-brand-link)}.public-links .login-link{background:var(--app-brand-primary);color:var(--app-on-brand);margin-inline-start:10px}.menu-toggle{display:none;border:1px solid var(--app-brand-300);border-radius:10px;padding:9px 12px;background:var(--app-surface);color:var(--app-brand-text);gap:8px;align-items:center}
    @media(max-width:700px){.public-header{min-height:66px;padding:10px 16px;flex-wrap:wrap;gap:10px}.brand-text{display:none}.header-search{order:3;flex-basis:100%;max-width:none}.menu-toggle{display:flex}.public-links{display:none;width:100%;align-items:stretch;flex-direction:column;gap:2px;padding:8px 0}.public-links.open{display:flex}.public-links a{padding:12px}.public-links .login-link{margin:4px 0 0;text-align:center}.theme-choice select{width:100%;max-width:none}.user-menu{align-self:center}}
    @media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition:none!important}}
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicNavComponent {
  readonly menuOpen = signal(false);
  readonly userMenuOpen = signal(false);
  readonly compact = signal(false);
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly themeService = inject(ThemeService);
  readonly themeChoice = toSignal(this.themeService.choice$, { initialValue: this.themeService.choice });

  @HostListener('window:scroll')
  onScroll(): void {
    this.compact.set(window.scrollY > 48);
  }

  submitSearch(value: string): void {
    const query = value.trim();
    this.close();
    void this.router.navigate(['/catalog'], { queryParams: query ? { q: query } : {} });
  }

  avatarInitials(): string {
    const name = this.auth.username() ?? '';
    return Array.from(name.trim())[0]?.toUpperCase() ?? 'ک';
  }

  roleLabel(): string {
    const role = (this.auth.role() ?? '').toUpperCase();
    if (role === 'ADMIN') return 'مدیر سامانه';
    if (role === 'MEMBER') return 'عضو';
    if (role === 'LIBRARIAN') return 'کتابدار';
    return 'کارمند';
  }

  accountRoute(): string {
    return (this.auth.role() ?? '').toUpperCase() === 'MEMBER' ? '/account' : '/dashboard';
  }

  logout(): void {
    this.userMenuOpen.set(false);
    this.close();
    this.auth.logout();
    void this.router.navigate(['/']);
  }

  setTheme(choice: ThemeChoice): void {
    if (choice !== 'light' && choice !== 'dark' && choice !== 'system') return;
    this.themeService.setTheme(choice);
  }

  close(): void { this.menuOpen.set(false); this.userMenuOpen.set(false); }
}
