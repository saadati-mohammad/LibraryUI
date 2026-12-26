import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CreateLibraryBranch, CreateShelfLocation, LibraryBranch, ShelfLocation } from '../model/library-branch.model';

/** Row 187: branches and shelf locations administration. */
@Injectable({ providedIn: 'root' })
export class LibraryBranchService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/admin/branches`;

  list(): Observable<LibraryBranch[]> { return this.http.get<LibraryBranch[]>(this.baseUrl); }
  create(request: CreateLibraryBranch): Observable<LibraryBranch> {
    return this.http.post<LibraryBranch>(this.baseUrl, request);
  }
  locations(branchId: number): Observable<ShelfLocation[]> {
    return this.http.get<ShelfLocation[]>(`${this.baseUrl}/${branchId}/locations`);
  }
  createLocation(branchId: number, request: CreateShelfLocation): Observable<ShelfLocation> {
    return this.http.post<ShelfLocation>(`${this.baseUrl}/${branchId}/locations`, request);
  }
}
