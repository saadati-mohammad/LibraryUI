import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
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
