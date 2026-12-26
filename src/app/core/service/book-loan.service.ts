import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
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

  createLoan(request: CreateLoanRequest): Observable<BookLoanModel> {
    // A fresh idempotency key per submission lets the server deduplicate a
    // retry after a lost response instead of creating the loan twice (row 173
    // definition; the quick desk reuses the same key across its own retries).
    const key = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : '';
    return this.http.post<BookLoanModel>(this.baseUrl, request, key ? { headers: { 'Idempotency-Key': key } } : {});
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
    return this.http.put<BookLoanModel>(`${this.baseUrl}/${loanId}/renew`, {});
  }

  returnLoan(loanId: number): Observable<BookLoanModel> {
    return this.http.put<BookLoanModel>(`${this.baseUrl}/${loanId}/return`, {});
  }
}
