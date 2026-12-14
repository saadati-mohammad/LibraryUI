import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { WorkService } from './work.service';

describe('WorkService', () => {
  let service: WorkService; let http: HttpTestingController;
  const base = `${environment.apiUrl}/works`;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(WorkService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('uses the backend Work CRUD, paging and detail endpoints', () => {
    service.list('اثر', 1, 20, 'title,asc').subscribe();
    const list = http.expectOne(request => request.url === base);
    expect(list.request.params.get('q')).toBe('اثر'); expect(list.request.params.get('page')).toBe('1');
    expect(list.request.params.get('size')).toBe('20'); expect(list.request.params.get('sort')).toBe('title,asc'); list.flush({content: []});
    service.get(7).subscribe(); http.expectOne(`${base}/7`).flush({id: 7, title: 'اثر'});
    service.create({title: 'اثر'}).subscribe(); const create = http.expectOne(base); expect(create.request.method).toBe('POST'); expect(create.request.body).toEqual({title: 'اثر'}); create.flush({});
    service.update(7, {title: 'جدید', subject: null}).subscribe(); const update = http.expectOne(`${base}/7`); expect(update.request.method).toBe('PUT'); expect(update.request.body).toEqual({title: 'جدید', subject: null}); update.flush({});
    service.editions(7, 2).subscribe(); const editions = http.expectOne(request => request.url === `${base}/7/editions`); expect(editions.request.params.get('page')).toBe('2'); editions.flush({content: []});
    service.items(7).subscribe(); http.expectOne(`${base}/7/items`).flush([]);
    service.delete(7).subscribe(); const remove = http.expectOne(`${base}/7`); expect(remove.request.method).toBe('DELETE'); remove.flush(null);
  });
});
