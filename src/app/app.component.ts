import { Component, ChangeDetectionStrategy, HostListener, inject } from '@angular/core';
import { RouterModule } from '@angular/router';
import { BaseLayoutComponent } from './layout/base-layout/base-layout.component';
import { ConnectivityService } from './core/service/connectivity.service';

@Component({
  selector: 'app-root',
  imports: [RouterModule, BaseLayoutComponent],
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.Eager
})
export class AppComponent {
  private readonly connectivity = inject(ConnectivityService);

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
