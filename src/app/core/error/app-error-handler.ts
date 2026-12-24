import { ErrorHandler, Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';

/**
 * Global error handler: logs the failure (never swallowed) and sends the user
 * to the branded `/500` screen so an unhandled crash does not leave a broken
 * page on screen. Navigation is skipped when already on `/500` to avoid loops.
 */
@Injectable()
export class AppErrorHandler implements ErrorHandler {
  private readonly router = inject(Router);

  handleError(error: unknown): void {
    console.error('Unhandled application error', error);
    if (this.router.url === '/500') return;
    void this.router.navigateByUrl('/500');
  }
}
