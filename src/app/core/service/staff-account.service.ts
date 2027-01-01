import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CreateStaffAccount, StaffAccount, StaffRole, UpdateStaffAccount } from '../model/staff-account.model';

@Injectable({ providedIn: 'root' })
export class StaffAccountService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/admin/staff-accounts`;
  private readonly invitationsUrl = `${environment.apiUrl}/admin/staff-invitations`;

  list(): Observable<StaffAccount[]> { return this.http.get<StaffAccount[]>(this.baseUrl); }
  create(request: CreateStaffAccount): Observable<StaffAccount> {
    return this.http.post<StaffAccount>(this.baseUrl, request);
  }
  update(id: number, request: UpdateStaffAccount): Observable<StaffAccount> {
    return this.http.put<StaffAccount>(`${this.baseUrl}/${id}`, request);
  }
  deactivate(id: number): Observable<StaffAccount> {
    return this.http.delete<StaffAccount>(`${this.baseUrl}/${id}`);
  }
  /** Request a mail-delivered invitation; the raw capability is never returned to the browser. */
  invite(email: string, role: StaffRole): Observable<{ success: boolean; message?: string }> {
    return this.http.post<{ success: boolean; message?: string }>(this.invitationsUrl, { email, role });
  }

  reactivate(id: number): Observable<StaffAccount> {
    return this.http.post<StaffAccount>(`${this.baseUrl}/${id}/reactivate`, {});
  }
}
