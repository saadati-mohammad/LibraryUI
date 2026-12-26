import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { CatalogAuthorityService } from './catalog-authority.service';
import { environment } from '../../../environments/environment';

describe('CatalogAuthorityService (row 106)', () => {
  let httpMock: HttpTestingController;
  let service: CatalogAuthorityService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), CatalogAuthorityService],
    });
    service = TestBed.inject(CatalogAuthorityService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('queries the authors endpoint and normalizes Persian/Arabic variants', async () => {
    const promise = firstValueFrom(service.search('authors', 'كاظمي'));
    const req = httpMock.expectOne(r => r.url === `${environment.apiUrl}/catalog/authors` && r.params.get('q') === 'کاظمی');
    expect(req.request.method).toBe('GET');
    req.flush([
      { id: 2, name: 'محمد کاظمی' },
      { id: 1, name: 'علی کاظمی' },
      { id: 3, name: 'رضا احمدی' },
      { id: 4, name: 'علی کاظمی' },
    ]);
    // Deduped, substring-filtered, Persian-sorted.
    await expect(promise).resolves.toEqual(['علی کاظمی', 'محمد کاظمی']);
  });

  it('degrades to an empty list on HTTP failure', async () => {
    const promise = firstValueFrom(service.search('subjects', 'x'));
    const req = httpMock.expectOne(r => r.url.includes('/catalog/subjects'));
    req.flush('boom', { status: 500, statusText: 'Server Error' });
    await expect(promise).resolves.toEqual([]);
  });

  it('creates a new authority with a normalized name', async () => {
    const promise = firstValueFrom(service.create('publishers', '  انتشارات  نمونه '));
    const req = httpMock.expectOne(`${environment.apiUrl}/catalog/publishers`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ name: 'انتشارات نمونه' });
    req.flush({ id: 9, name: 'انتشارات نمونه' });
    await expect(promise).resolves.toMatchObject({ id: 9 });
  });
});
