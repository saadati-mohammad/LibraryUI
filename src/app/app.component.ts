import { Component, ChangeDetectionStrategy, HostListener, inject } from '@angular/core';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import { RouterModule } from '@angular/router';
import { BaseLayoutComponent } from './layout/base-layout/base-layout.component';
import { CookieConsentComponent } from './shared/component/cookie-consent/cookie-consent.component';
import { ConnectivityService } from './core/service/connectivity.service';
import { RouteMetaService } from './core/service/route-meta.service';

@Component({
  selector: 'app-root',
  imports: [RouterModule, BaseLayoutComponent, CookieConsentComponent, MatSnackBarModule],
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.Eager
})
export class AppComponent {
  private readonly connectivity = inject(ConnectivityService);
  /** ردیف ۲۹: og:title/og:url/canonical بعد از هر ناوبری. */
  private readonly routeMeta = inject(RouteMetaService);

  /** ردیف ۱۲۹: قطع اتصال → صفحهٔ برند آفلاین؛ برقراری اتصال → بازگشت به مسیر قبلی. */
  @HostListener('window:offline')
  onOffline(): void {
    this.connectivity.goOffline();
  }

  @HostListener('window:online')
  onOnline(): void {
    this.connectivity.goOnline();
  }
}
