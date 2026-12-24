import { HttpClient } from '@angular/common/http';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, interval, of, startWith, switchMap, Subject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

/**
 * Single source of truth for the header's unread-notification badge.
 *
 * - The count loads synchronously on construction (via `startWith`) and is
 *   re-fetched every 60s; `refresh()` nudges the same stream after
 *   read/read-all. All triggers share ONE `switchMap`, so a stale in-flight
 *   response is cancelled instead of racing a newer one (checklist row 181).
 * - 401/403/network errors resolve to `null` (unknown) — never a fake `0`.
 * - No `timer(0, …)`: the deterministic sync-start keeps the unit tests free
 *   of scheduler/tick ambiguity.
 */
@Injectable({ providedIn: 'root' })
export class NotificationCounterService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly destroy = inject(DestroyRef);
  private readonly refreshTrigger = new Subject<void>();

  /** Unread count, or `null` when unknown (logged out, error, or in-flight). */
  readonly unread = signal<number | null>(null);

  /** Ask for a fresh count (e.g. right after read/read-all). Race-safe by design. */
  refresh(): void {
    this.refreshTrigger.next();
  }

  constructor() {
    this.refreshTrigger
      .pipe(
        startWith(undefined),
        switchMap(() =>
          this.auth.isAuthenticated()
            ? this.http
                .get<{ count: number }>(`${environment.apiUrl}/notifications/unread-count`)
                .pipe(catchError(() => of(null)))
            : of(null),
        ),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe((result) => this.unread.set(result?.count ?? null));

    interval(60_000)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe(() => this.refresh());
  }
}
