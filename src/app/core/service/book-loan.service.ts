import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { BookLoanFilterModel, BookLoanModel, CreateLoanRequest } from '../model/bookLoanModel';
import { PaginatedResponse } from '../model/paginated-response.model';
import { buildQueryParams } from '../util/http-request.util';


@Injectable({
  providedIn: 'root'
})
export class BookLoanService {
  readonly baseUrl: string = `${environment.apiUrl}/loan`;

  private readonly http = inject(HttpClient);

  getLoanList(
    filters?: Partial<BookLoanFilterModel>,
    page = 0,
    size = 10,
    sort = 'id,desc'
  ): Observable<PaginatedResponse<BookLoanModel>> {
    // `buildQueryParams` keeps falsy-but-meaningful filters (`status: 'RETURNED'`, empty
    // vs. absent date bounds) while dropping unset ones.
    const params = buildQueryParams(filters, page, size, sort);
    return this.http.get<PaginatedResponse<BookLoanModel>>(this.baseUrl, { params });
  }

  createLoan(request: CreateLoanRequest, idempotencyKey?: string): Observable<BookLoanModel> {
    // Quick-desk rows pass their own persisted key. The regular form stores its key
    // in sessionStorage before the POST, so response-loss/reload retries use the same key.
    if (idempotencyKey?.trim()) {
      return this.http.post<BookLoanModel>(this.baseUrl, request, {
        headers: { 'Idempotency-Key': this.validateKey(idempotencyKey) },
      });
    }
    return this.withPendingKey('loan:create', request, key =>
      this.http.post<BookLoanModel>(this.baseUrl, request, { headers: { 'Idempotency-Key': key } }),
    );
  }

  /** Row 68: operator due-date change with an auditable reason (LoanOpsController). */
  updateDueDate(loanId: number, dueDate: string, reason: string): Observable<{ id: number; dueDate: string }> {
    return this.http.post<{ id: number; dueDate: string }>(`${this.baseUrl}/${loanId}/due-date`, { dueDate, reason });
  }

  /** Row 68: operator status change (LOST/DAMAGED/CLAIMED_RETURNED/ON_LOAN/RETURNED) with a reason. */
  updateStatus(loanId: number, status: string, reason: string): Observable<{ id: number; status: string }> {
    return this.http.post<{ id: number; status: string }>(`${this.baseUrl}/${loanId}/status`, { status, reason });
  }

  renewLoan(loanId: number): Observable<BookLoanModel> {
    return this.withPendingKey(`loan:renew:${loanId}`, { loanId }, key =>
      this.http.put<BookLoanModel>(`${this.baseUrl}/${loanId}/renew`, {}, {
        headers: { 'Idempotency-Key': key },
      }),
    );
  }

  returnLoan(loanId: number): Observable<BookLoanModel> {
    return this.withPendingKey(`loan:return:${loanId}`, { loanId }, key =>
      this.http.put<BookLoanModel>(`${this.baseUrl}/${loanId}/return`, {}, {
        headers: { 'Idempotency-Key': key },
      }),
    );
  }

  private withPendingKey<T>(
    scope: string,
    payload: unknown,
    send: (key: string) => Observable<T>,
  ): Observable<T> {
    const pending = this.getOrCreatePendingKey(scope, payload);
    return send(pending.key).pipe(tap({
      next: () => this.clearPendingKey(pending.storageKey, pending.fingerprint),
    }));
  }

  private getOrCreatePendingKey(scope: string, payload: unknown): {
    key: string;
    storageKey: string;
    fingerprint: string;
  } {
    if (typeof window === 'undefined' || typeof window.sessionStorage === 'undefined') {
      throw new Error('This browser cannot persist an idempotency key; the operation was not sent.');
    }
    const storageKey = `library:idempotency:${scope}`;
    const fingerprint = JSON.stringify(payload);
    try {
      const current = window.sessionStorage.getItem(storageKey);
      if (current) {
        const parsed = JSON.parse(current) as { key?: unknown; fingerprint?: unknown };
        if (typeof parsed.key !== 'string' || typeof parsed.fingerprint !== 'string') {
          throw new Error('The previous request record is invalid. Reconcile it before continuing.');
        }
        if (parsed.fingerprint !== fingerprint) {
          throw new Error('A previous request has an unknown outcome. Reconcile it before sending a different request.');
        }
        return { key: this.validateKey(parsed.key), storageKey, fingerprint };
      }
      const key = this.validateKey(
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : '',
      );
      window.sessionStorage.setItem(storageKey, JSON.stringify({ key, fingerprint }));
      return { key, storageKey, fingerprint };
    } catch (error) {
      if (error instanceof Error && error.message.includes('previous request')) throw error;
      throw new Error('The browser could not persist a safe retry key; the operation was not sent.');
    }
  }

  private clearPendingKey(storageKey: string, fingerprint: string): void {
    try {
      const current = window.sessionStorage.getItem(storageKey);
      if (!current) return;
      const parsed = JSON.parse(current) as { fingerprint?: unknown };
      if (parsed.fingerprint === fingerprint) window.sessionStorage.removeItem(storageKey);
    } catch {
      // Keep the key if cleanup fails; a replay is safer than a duplicate mutation.
    }
  }

  private validateKey(value: string): string {
    const key = value.trim();
    if (!key || key.length > 120) throw new Error('A secure idempotency key is required.');
    return key;
  }
}
