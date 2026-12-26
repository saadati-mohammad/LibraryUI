import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { compareFa, normalizeFaInput } from '../util/persian-text.util';

export type AuthorityKind = 'authors' | 'publishers' | 'subjects';

export interface AuthorityItem { id: number; name: string; [key: string]: unknown }

/**
 * Row 106: suggestion source for the book form's author/publisher/subject
 * comboboxes. Backed by the existing catalog-authorities endpoints
 * (`GET /catalog/{kind}?q=`). The publishers endpoint may ignore `q`, so
 * results are always substring-filtered client-side after normalization;
 * failures degrade to an empty list (free-text entry stays possible).
 */
@Injectable({ providedIn: 'root' })
export class CatalogAuthorityService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/catalog`;

  search(kind: AuthorityKind, query: string): Observable<string[]> {
    const q = normalizeFaInput(query).trim();
    const params = q ? new HttpParams().set('q', q) : undefined;
    return this.http.get<AuthorityItem[]>(`${this.url}/${kind}`, params ? { params } : undefined).pipe(
      map(items => {
        const unique = [...new Set(items.map(item => item.name).filter(name => !!name))];
        const filtered = q
          ? unique.filter(name => normalizeFaInput(name).toLowerCase().includes(q.toLowerCase()))
          : unique;
        return filtered.sort(compareFa).slice(0, 20);
      }),
      catchError(() => of<string[]>([])),
    );
  }

  create(kind: AuthorityKind, name: string): Observable<AuthorityItem> {
    return this.http.post<AuthorityItem>(`${this.url}/${kind}`, {
      name: normalizeFaInput(name).trim().replace(/\s+/g, ' '),
    });
  }
}
