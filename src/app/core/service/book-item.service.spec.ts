import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { BookItemService } from './book-item.service';
import { environment } from '../../../environments/environment';

describe('BookItemService', () => {
  let service: BookItemService;
  let http: HttpTestingController;
  const base = `${environment.apiUrl}/book-items`;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(BookItemService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('uses the staff item endpoints and encodes barcodes', () => {
    service.list(2).subscribe(); http.expectOne(`${base}/book/2`).flush([]);
    service.byBarcode('A/B').subscribe(); http.expectOne(`${base}/barcode/A%2FB`).flush({});
    service.create({ bookId: 2, barcode: 'BK-2-1' }).subscribe();
    const create = http.expectOne(base); expect(create.request.method).toBe('POST'); expect(create.request.body).toEqual({ bookId: 2, barcode: 'BK-2-1' }); create.flush({});
    service.updateStatus(3, 'IN_REPAIR').subscribe(); const patch = http.expectOne(`${base}/3/status`); expect(patch.request.method).toBe('PATCH'); expect(patch.request.body).toEqual({ status: 'IN_REPAIR' }); patch.flush({});
    service.reconcile(2).subscribe(); const reconcile = http.expectOne(`${base}/book/2/reconcile`); expect(reconcile.request.method).toBe('POST'); reconcile.flush([]);
    service.withdraw(3).subscribe(); const remove = http.expectOne(`${base}/3`); expect(remove.request.method).toBe('DELETE'); remove.flush(null);
  });
});
