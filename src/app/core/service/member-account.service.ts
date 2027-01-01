import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PaginatedResponse } from '../model/paginated-response.model';
import { MemberFine, MemberLoan, MemberProfile, MemberReservation } from '../model/public-catalog.model';
import { PendingMutationKeyService } from './pending-mutation-key.service';

@Injectable({ providedIn: 'root' })
export class MemberAccountService {
  private readonly http = inject(HttpClient);
  private readonly pendingKeys = inject(PendingMutationKeyService);
  private readonly url = `${environment.apiUrl}/account`;
  profile(): Observable<MemberProfile> { return this.http.get<MemberProfile>(`${this.url}/me`); }
  updatePhone(phone: string): Observable<MemberProfile> { return this.http.patch<MemberProfile>(`${this.url}/profile`, { phone }); }
  loans(page = 0): Observable<PaginatedResponse<MemberLoan>> { return this.http.get<PaginatedResponse<MemberLoan>>(`${this.url}/loans`, { params: new HttpParams().set('page', page).set('size', 25) }); }
  renewLoan(id: number): Observable<MemberLoan> {
    return this.pendingKeys.withKey(`member:loan:renew:${id}`, { id }, key =>
      this.http.post<MemberLoan>(`${this.url}/loans/${id}/renew`, {}, {
        headers: { 'Idempotency-Key': key },
      }),
    );
  }
  fines(): Observable<MemberFine[]> { return this.http.get<MemberFine[]>(`${this.url}/fines`); }
  reservations(): Observable<MemberReservation[]> { return this.http.get<MemberReservation[]>(`${this.url}/reservations`); }
  reserve(bookId: number): Observable<MemberReservation> {
    return this.pendingKeys.withKey(`member:reservation:create:${bookId}`, { bookId }, key =>
      this.http.post<MemberReservation>(`${this.url}/reservations`, { bookId }, {
        headers: { 'Idempotency-Key': key },
      }),
    );
  }
  cancelReservation(id: number): Observable<MemberReservation> {
    return this.pendingKeys.withKey(`member:reservation:cancel:${id}`, { id }, key =>
      this.http.delete<MemberReservation>(`${this.url}/reservations/${id}`, {
        headers: { 'Idempotency-Key': key },
      }),
    );
  }
}
