import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface MembershipPlanOption {
  id: number;
  code: string;
  name: string;
  description: string | null;
  loanDays: number;
  maxLoans: number;
  maxRenewals: number;
  maxReservations: number;
  finePerDay: number;
  active: boolean;
}

@Injectable({ providedIn: 'root' })
export class MembershipPlanService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/membership-plans`;

  listForAssignment(): Observable<MembershipPlanOption[]> {
    return this.http.get<MembershipPlanOption[]>(this.url);
  }
}
