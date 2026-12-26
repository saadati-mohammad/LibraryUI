import { Injectable, inject } from '@angular/core';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { MatSnackBar, MatSnackBarRef } from '@angular/material/snack-bar';
import { take } from 'rxjs';

export interface ToastOptions {
  kind?: 'info' | 'success' | 'error';
  duration?: number;
  /** Action button label; defaults to «بستن». Pass «واگرد» with `onAction` for undo. */
  actionLabel?: string;
  onAction?: () => void;
}

interface QueuedToast { message: string; options: ToastOptions }

/**
 * Row 109: one toast surface for the whole app.
 * - Serializes messages through a queue so bursts (e.g. import results plus a
 *   reload error) never overwrite each other.
 * - Supports an undo/action button via `actionLabel` + `onAction`.
 * - Announces every message through the CDK LiveAnnouncer (`aria-live`) in
 *   addition to the snackbar's own role, so assistive tech hears toasts even
 *   when the visual surface is superseded.
 * - Kinds map to the token-based panel classes in `styles.css`.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly snackBar = inject(MatSnackBar);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly queue: QueuedToast[] = [];
  private active: MatSnackBarRef<unknown> | null = null;

  show(message: string, options: ToastOptions = {}): void {
    this.queue.push({ message, options });
    this.pump();
  }

  success(message: string, options: ToastOptions = {}): void {
    this.show(message, { kind: 'success', ...options });
  }

  error(message: string, options: ToastOptions = {}): void {
    this.show(message, { duration: 7000, ...options, kind: 'error' });
  }

  info(message: string, options: ToastOptions = {}): void {
    this.show(message, { kind: 'info', ...options });
  }

  /** Drops queued toasts and dismisses the visible one (session changes, navigation). */
  dismissAll(): void {
    this.queue.length = 0;
    this.active?.dismiss();
  }

  private pump(): void {
    if (this.active || !this.queue.length) return;
    const { message, options } = this.queue.shift()!;
    this.announcer.announce(message);
    const ref = this.snackBar.open(message, options.actionLabel ?? 'بستن', {
      duration: options.duration ?? (options.kind === 'error' ? 7000 : 5000),
      direction: 'rtl',
      horizontalPosition: 'center',
      verticalPosition: 'bottom',
      panelClass: [options.kind ? `library-toast library-toast-${options.kind}` : 'library-toast'],
    });
    this.active = ref;
    if (options.onAction) {
      const onAction = options.onAction;
      ref.onAction().pipe(take(1)).subscribe(() => onAction());
    }
    ref.afterDismissed().pipe(take(1)).subscribe(() => {
      if (this.active === ref) this.active = null;
      this.pump();
    });
  }
}
