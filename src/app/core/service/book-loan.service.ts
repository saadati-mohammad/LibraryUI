import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { BookLoanFilterModel, BookLoanModel, CreateLoanRequest } from '../model/bookLoanModel';
import { PaginatedResponse } from '../model/paginated-response.model';
import { buildQueryParams } from '../util/http-request.util';
import { PendingMutationKeyService } from './pending-mutation-key.service';


@Injectable({
  providedIn: 'root'
})
export class BookLoanService {
  readonly baseUrl: string = `${environment.apiUrl}/loan`;

  private readonly http = inject(HttpClient);
  private readonly pendingKeys = inject(PendingMutationKeyService);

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
    return this.pendingKeys.withKey('loan:create', request, key =>
      this.http.post<BookLoanModel>(this.baseUrl, request, { headers: { 'Idempotency-Key': key } }),
    );
  }

  /** Row 68: operator due-date change with an auditable reason (LoanOpsController). */
  updateDueDate(loanId: number, dueDate: string, reason: string): Observable<{ id: number; dueDate: string }> {
    const payload = { loanId, dueDate, reason };
    return this.pendingKeys.withKey(`loan:due-date:${loanId}`, payload, key =>
      this.http.post<{ id: number; dueDate: string }>(`${this.baseUrl}/${loanId}/due-date`, { dueDate, reason }, {
        headers: { 'Idempotency-Key': key },
      }),
    );
  }

  /** Row 68: operator status change (LOST/DAMAGED/CLAIMED_RETURNED/ON_LOAN/RETURNED) with a reason. */
  updateStatus(loanId: number, status: string, reason: string): Observable<{ id: number; status: string }> {
    const payload = { loanId, status, reason };
    return this.pendingKeys.withKey(`loan:status:${loanId}`, payload, key =>
      this.http.post<{ id: number; status: string }>(`${this.baseUrl}/${loanId}/status`, { status, reason }, {
        headers: { 'Idempotency-Key': key },
      }),
    );
  }

  renewLoan(loanId: number): Observable<BookLoanModel> {
    return this.pendingKeys.withKey(`loan:renew:${loanId}`, { loanId }, key =>
      this.http.put<BookLoanModel>(`${this.baseUrl}/${loanId}/renew`, {}, {
        headers: { 'Idempotency-Key': key },
      }),
    );
  }

  returnLoan(loanId: number): Observable<BookLoanModel> {
    return this.pendingKeys.withKey(`loan:return:${loanId}`, { loanId }, key =>
      this.http.put<BookLoanModel>(`${this.baseUrl}/${loanId}/return`, {}, {
        headers: { 'Idempotency-Key': key },
      }),
    );
  }


}
