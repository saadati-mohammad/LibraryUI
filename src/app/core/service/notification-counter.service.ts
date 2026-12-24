import { HttpClient } from '@angular/common/http';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, mergeWith, of, switchMap, timer, Subject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

/**
 * Single source of truth for the header's unread-notification badge.
 *
 * - Polls every 60s and can be nudged manually (`refresh()` after read/read-all),
 *   with all triggers merged into ONE stream so `switchMap` cancels stale
 *   in-flight responses: a delayed answer can never overwrite a newer count
 *   (the "race after read/read-all" from checklist row 181).
 * - 401/403/network errors resolve to `null` (unknown) — never a fake `0`.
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
    timer(0, 60_000)
      .pipe(
        mergeWith(this.refreshTrigger),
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
  }
}
