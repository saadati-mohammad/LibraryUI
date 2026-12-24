import { Component, ChangeDetectionStrategy, DestroyRef, inject, signal } from '@angular/core';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationSkipped,
  NavigationStart,
  Router,
  RouterModule,
} from '@angular/router';
import { toSignal, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { AuthService } from '../../core/service/auth.service';
import { HeaderComponent } from '../../shared/component/header/header.component';
import { AccessibilityControlsComponent } from '../../shared/component/accessibility-controls/accessibility-controls.component';
import { FooterComponent } from '../../shared/component/footer/footer.component';

@Component({
  selector: 'app-base-layout',
  imports: [RouterModule, HeaderComponent, FooterComponent, AccessibilityControlsComponent],
  templateUrl: './base-layout.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './base-layout.component.css'
})
export class BaseLayoutComponent {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly destroy = inject(DestroyRef);

  /** آیا ناوبری در جریان است — نوار پیشرفت بالای صفحه. */
  readonly navigating = signal(false);
  /** اعلام تغییر مسیر برای صفحه‌خوان‌ها؛ همیشه در DOM می‌ماند تا aria-live کار کند. */
  readonly routeAnnouncement = signal('');

  /** ناوبری اولیه (بارگذاری صفحه) نباید فوکوس را بدزدد. */
  private initialNavigationDone = false;

  constructor() {
    this.router.events.pipe(
      filter((event): event is NavigationStart | NavigationEnd | NavigationCancel | NavigationError | NavigationSkipped =>
        event instanceof NavigationStart
        || event instanceof NavigationEnd
        || event instanceof NavigationCancel
        || event instanceof NavigationError
        || event instanceof NavigationSkipped),
      takeUntilDestroyed(this.destroy),
    ).subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.navigating.set(true);
        return;
      }
      this.navigating.set(false);
      if (!(event instanceof NavigationEnd)) return;
      if (!this.initialNavigationDone) {
        this.initialNavigationDone = true;
        return;
      }
      this.announceAndFocus();
    });
  }

  readonly showHeader = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => this.hasStaffHeader(event.urlAfterRedirects)),
    ),
    { initialValue: this.hasStaffHeader(this.router.url) },
  );

  readonly pageTitle = toSignal(this.router.events.pipe(
    filter((event): event is NavigationEnd => event instanceof NavigationEnd),
    map(() => this.currentPageTitle()),
  ), { initialValue: this.currentPageTitle() });

  /** بعد از هر ناوبری کاربر: اعلام عنوان صفحه و انتقال فوکوس به h1 محتوا. */
  private announceAndFocus(): void {
    const title = this.currentPageTitle();
    this.routeAnnouncement.set(title ? `${title} باز شد.` : 'تغییر مسیر انجام شد.');
    if (typeof document === 'undefined') return;
    const main = document.getElementById('main-content');
    if (!main) return;
    const heading = main.querySelector('h1');
    const target = heading instanceof HTMLElement ? heading : main;
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus();
  }

  private currentPageTitle(): string {
    let route = this.router.routerState.snapshot.root;
    while (route.firstChild) route = route.firstChild;
    return (route.title ?? '').replace(/\s*[—|]\s*کتابخانه$/, '');
  }

  private hasStaffHeader(url: string): boolean {
    const path = url.split(/[?#]/, 1)[0];
    if (path === '/notifications' || path === '/messages') return ['ADMIN', 'LIBRARIAN'].includes(this.auth.role()?.toUpperCase() ?? '');
    return ['/security-overview', '/migration-preview', '/collection-register', '/history', '/library-configuration', '/catalog-authorities', '/membership-plans', '/settings', '/audit', '/fines', '/reports', '/search', '/inventory', '/dashboard', '/book', '/works', '/person', '/loan', '/reservation', '/staff-accounts', '/input-devices'].some(
      route => path === route || path.startsWith(`${route}/`),
    );
  }
}
