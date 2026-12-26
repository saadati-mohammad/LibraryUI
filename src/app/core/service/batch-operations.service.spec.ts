import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { BatchOperationsService } from './batch-operations.service';

describe('BatchOperationsService (row 46)', () => {
  let httpMock: HttpTestingController;
  let service: BatchOperationsService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), BatchOperationsService],
    });
    service = TestBed.inject(BatchOperationsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('posts bulk status for the selected copies', async () => {
    const promise = firstValueFrom(service.updateStatus([3, 5], 'IN_REPAIR'));
    const req = httpMock.expectOne(`${environment.apiUrl}/admin/batch/items/status`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ ids: [3, 5], status: 'IN_REPAIR' });
    req.flush({ updated: 2 });
    await expect(promise).resolves.toEqual({ updated: 2 });
  });

  it('posts bulk location for the selected copies', async () => {
    const promise = firstValueFrom(service.updateLocation([3], 'قفسهٔ B-۳'));
    const req = httpMock.expectOne(`${environment.apiUrl}/admin/batch/items/location`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ ids: [3], locationCode: 'قفسهٔ B-۳' });
    req.flush({ updated: 1 });
    await expect(promise).resolves.toEqual({ updated: 1 });
  });
});
