import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { AuthService } from '../../core/service/auth.service';
import { ConfirmationService } from '../../shared/service/confirmation.service';

interface CashSession {
  id: number;
  openedBy: string | null;
  closedBy: string | null;
  openedAt: string;
  closedAt: string | null;
  openingAmount: number | null;
  closingAmount: number | null;
  note: string | null;
}

/**
 * Row 149: daily cash-fund totals computed from the returned sessions.
 * «موجودی پایانی» sums closing amounts of sessions closed today; «اختلاف»
 * sums (closing − opening). Both are derived client-side from the same list
 * the server returned — no server aggregate is invented.
 */
export function summarizeCashSessions(
  sessions: CashSession[],
  today: Date = new Date(),
): { closedToday: number; closingTotal: number; differenceTotal: number } {
  const day = (value: string) => {
    const date = new Date(value);
    return date.getFullYear() === today.getFullYear()
      && date.getMonth() === today.getMonth()
      && date.getDate() === today.getDate();
  };
  const closed = sessions.filter((s) => s.closedAt !== null && day(s.closedAt));
  return {
    closedToday: closed.length,
    closingTotal: closed.reduce((sum, s) => sum + (s.closingAmount ?? 0), 0),
    differenceTotal: closed.reduce((sum, s) => sum + ((s.closingAmount ?? 0) - (s.openingAmount ?? 0)), 0),
  };
}

@Component({
  selector: 'app-cash-fund',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './cash-fund.component.html',
  styleUrl: '../admin/admin-page.css',
})
export class CashFundComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly destroy = inject(DestroyRef);
  private readonly confirm = inject(ConfirmationService);
  readonly username = inject(AuthService).username;
  private readonly url = `${environment.apiUrl}/admin/cash-fund`;

  sessions: CashSession[] = [];
  loading = false;
  saving = false;
  error = '';
  message = '';
  openingAmount: number | null = null;
  note = '';
  closingFor: CashSession | null = null;
  closingAmount: number | null = null;

  ngOnInit(): void {
    this.load();
  }

  get todaySummary(): { closedToday: number; closingTotal: number; differenceTotal: number } {
    return summarizeCashSessions(this.sessions);
  }

  load(): void {
    if (this.loading) return;
    this.loading = true;
    this.error = '';
    this.http.get<CashSession[]>(this.url).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: (sessions) => {
        this.sessions = sessions;
        this.loading = false;
      },
      error: (error) => {
        this.loading = false;
        this.error = apiErrorMessage(error, 'جلسات صندوق دریافت نشد.');
      },
    });
  }

  async openSession(): Promise<void> {
    if (this.saving) return;
    if (this.openingAmount === null || !Number.isInteger(this.openingAmount) || this.openingAmount < 0) {
      this.error = 'مبلغ افتتاحیه باید عدد صحیح نامنفی باشد.';
      return;
    }
    const ok = await this.confirm.confirm({
      title: 'باز کردن جلسه صندوق',
      message: `جلسهٔ صندوق با مبلغ افتتاحیهٔ ${this.openingAmount} باز شود؟`,
      confirmLabel: 'باز کردن',
    });
    if (!ok || this.destroy.destroyed) return;
    this.saving = true;
    this.error = '';
    this.message = '';
    this.http.post<CashSession>(`${this.url}/open`, {
      openedBy: this.username() ?? '',
      openingAmount: this.openingAmount,
      note: this.note.trim() || null,
    }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => {
        this.saving = false;
        this.openingAmount = null;
        this.note = '';
        this.message = 'جلسهٔ صندوق باز شد.';
        this.load();
      },
      error: (error) => {
        this.saving = false;
        this.error = `${apiErrorMessage(error, 'باز کردن جلسه ممکن نشد.')} پیش از تکرار، فهرست را بازخوانی کنید.`;
      },
    });
  }

  startClose(session: CashSession): void {
    if (this.saving) return;
    this.closingFor = session;
    this.closingAmount = null;
    this.error = '';
  }

  async closeSession(): Promise<void> {
    const session = this.closingFor;
    if (!session || this.saving) return;
    if (this.closingAmount === null || !Number.isInteger(this.closingAmount) || this.closingAmount < 0) {
      this.error = 'مبلغ پایانی باید عدد صحیح نامنفی باشد.';
      return;
    }
    const ok = await this.confirm.confirm({
      title: 'بستن جلسه صندوق',
      message: `جلسهٔ صندوق «${session.openedBy ?? session.id}» با مبلغ پایانی ${this.closingAmount} بسته شود؟`,
      confirmLabel: 'بستن جلسه',
    });
    if (!ok || this.destroy.destroyed) return;
    this.saving = true;
    this.error = '';
    this.message = '';
    this.http.post<CashSession>(`${this.url}/${session.id}/close`, {
      closedBy: this.username() ?? '',
      closingAmount: this.closingAmount,
    }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => {
        this.saving = false;
        this.closingFor = null;
        this.closingAmount = null;
        this.message = 'جلسهٔ صندوق بسته شد.';
        this.load();
      },
      error: (error) => {
        this.saving = false;
        this.error = `${apiErrorMessage(error, 'بستن جلسه ممکن نشد.')} پیش از تکرار، فهرست را بازخوانی کنید.`;
      },
    });
  }
}
