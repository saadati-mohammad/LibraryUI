import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';

/**
 * Keeps track of where the user was before the connection dropped and
 * coordinates the `/offline` screen with the browser's online/offline events
 * (wired from `AppComponent`). When connectivity returns the user lands back
 * on the previous URL automatically.
 */
@Injectable({ providedIn: 'root' })
export class ConnectivityService {
  private readonly router = inject(Router);
  private returnUrl = '/';

  /** Browser went offline: remember the current page and show `/offline`. */
  goOffline(): void {
    if (this.router.url === '/offline') return;
    this.returnUrl = this.router.url || '/';
    void this.router.navigateByUrl('/offline');
  }

  /** Browser is back online: leave `/offline` for the remembered page. */
  goOnline(): void {
    if (this.router.url !== '/offline') return;
    void this.router.navigateByUrl(this.returnUrl || '/');
  }

  /** Manual retry from the offline screen: only navigate once actually online. */
  retry(): void {
    if (navigator.onLine) {
      void this.router.navigateByUrl(this.returnUrl || '/');
    } else {
      window.location.reload();
    }
  }
}
