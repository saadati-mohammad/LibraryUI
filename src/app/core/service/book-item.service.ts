import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { BookItem, BookItemStatus, CreateBookItem } from '../model/book-item.model';

@Injectable({ providedIn: 'root' })
export class BookItemService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/book-items`;

  list(bookId: number): Observable<BookItem[]> { return this.http.get<BookItem[]>(`${this.url}/book/${bookId}`); }
  byBarcode(barcode: string): Observable<BookItem> { return this.http.get<BookItem>(`${this.url}/barcode/${encodeURIComponent(barcode)}`); }
  create(request: CreateBookItem): Observable<BookItem> { return this.http.post<BookItem>(this.url, request); }
  updateStatus(id: number, status: BookItemStatus, conditionNote?: string): Observable<BookItem> {
    return this.http.patch<BookItem>(`${this.url}/${id}/status`, { status, ...(conditionNote !== undefined ? { conditionNote } : {}) });
  }
  withdraw(id: number): Observable<void> { return this.http.delete<void>(`${this.url}/${id}`); }
  reconcile(bookId: number): Observable<BookItem[]> { return this.http.post<BookItem[]>(`${this.url}/book/${bookId}/reconcile`, {}); }
}
