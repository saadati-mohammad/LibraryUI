import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LibraryBranchService } from './library-branch.service';

describe('LibraryBranchService (row 187)', () => {
  let httpMock: HttpTestingController;
  let service: LibraryBranchService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), LibraryBranchService],
    });
    service = TestBed.inject(LibraryBranchService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('lists branches from the admin branches endpoint', async () => {
    const promise = firstValueFrom(service.list());
    const req = httpMock.expectOne(`${environment.apiUrl}/admin/branches`);
    expect(req.request.method).toBe('GET');
    req.flush([{ id: 1, code: 'MAIN', name: 'مرکزی', address: null, hours: null, active: true }]);
    await expect(promise).resolves.toEqual([
      { id: 1, code: 'MAIN', name: 'مرکزی', address: null, hours: null, active: true },
    ]);
  });

  it('creates a branch with a POST body', async () => {
    const promise = firstValueFrom(service.create({ code: 'BR2', name: 'شعبهٔ دوم' }));
    const req = httpMock.expectOne(`${environment.apiUrl}/admin/branches`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ code: 'BR2', name: 'شعبهٔ دوم' });
    req.flush({ id: 2, code: 'BR2', name: 'شعبهٔ دوم', address: null, hours: null, active: true });
    await expect(promise).resolves.toMatchObject({ id: 2 });
  });

  it('lists and creates shelf locations under a branch', async () => {
    const listPromise = firstValueFrom(service.locations(7));
    const listReq = httpMock.expectOne(`${environment.apiUrl}/admin/branches/7/locations`);
    expect(listReq.request.method).toBe('GET');
    listReq.flush([]);
    await expect(listPromise).resolves.toEqual([]);

    const createPromise = firstValueFrom(service.createLocation(7, { code: 'SH-1', section: 'عمومی' }));
    const createReq = httpMock.expectOne(`${environment.apiUrl}/admin/branches/7/locations`);
    expect(createReq.request.method).toBe('POST');
    expect(createReq.request.body).toEqual({ code: 'SH-1', section: 'عمومی' });
    createReq.flush({ id: 3, code: 'SH-1', section: 'عمومی', shelf: null, rowLabel: null, columnLabel: null });
    await expect(createPromise).resolves.toMatchObject({ id: 3 });
  });
});
