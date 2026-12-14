import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { BookModel } from '../model/bookModel';
import { BookItem } from '../model/book-item.model';
import { PaginatedResponse } from '../model/paginated-response.model';
import { Work, WorkInput } from '../model/work.model';

@Injectable({ providedIn: 'root' })
export class WorkService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/works`;
  list(q = '', page = 0, size = 10, sort = 'id,desc') {
    const params = new HttpParams().set('q', q).set('page', page).set('size', size).set('sort', sort);
    return this.http.get<PaginatedResponse<Work>>(this.url, { params });
  }
  get(id: number) { return this.http.get<Work>(`${this.url}/${id}`); }
  create(data: WorkInput) { return this.http.post<Work>(this.url, data); }
  update(id: number, data: WorkInput) { return this.http.put<Work>(`${this.url}/${id}`, data); }
  delete(id: number) { return this.http.delete<void>(`${this.url}/${id}`); }
  editions(id: number, page = 0, size = 10, sort = 'id,desc') {
    const params = new HttpParams().set('page', page).set('size', size).set('sort', sort);
    return this.http.get<PaginatedResponse<BookModel>>(`${this.url}/${id}/editions`, { params });
  }
  items(id: number) { return this.http.get<BookItem[]>(`${this.url}/${id}/items`); }
}
