import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { BookItemStatus } from '../model/book-item.model';

/** Row 46: bulk operations on book copies (status / location). */
@Injectable({ providedIn: 'root' })
export class BatchOperationsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/admin/batch`;

  updateStatus(ids: number[], status: BookItemStatus): Observable<{ updated: number }> {
    return this.http.post<{ updated: number }>(`${this.baseUrl}/items/status`, { ids, status });
  }

  updateLocation(ids: number[], locationCode: string): Observable<{ updated: number }> {
    return this.http.post<{ updated: number }>(`${this.baseUrl}/items/location`, { ids, locationCode });
  }
}
