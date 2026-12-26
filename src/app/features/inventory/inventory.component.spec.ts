import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { By } from '@angular/platform-browser';

import { InventoryComponent } from './inventory.component';
import { KeyboardWedgeScannerDirective } from '../../shared/directive/keyboard-wedge-scanner.directive';
import { environment } from '../../../environments/environment';

describe('InventoryComponent (row 57)', () => {
  let fixture: ComponentFixture<InventoryComponent>;
  let http: HttpTestingController;

  const SESSION = { id: 3, name: 'جلسه آزمایشی', locationCode: null, status: 'OPEN', createdAt: '2026-01-01', closedAt: null };
  const base = `${environment.apiUrl}/admin/inventory/sessions`;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InventoryComponent],
      providers: [
        provideNoopAnimations(),
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(InventoryComponent);
    fixture.detectChanges();
    http.expectOne(base).flush([SESSION]);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('attaches the wedge directive to the barcode field', () => {
    // open the report so the barcode field exists
    [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')]
      .find(button => button.textContent?.includes('گزارش'))!
      .click();
    fixture.detectChanges();
    http.expectOne(`${base}/3/report`).flush({ session: SESSION, totalScans: 0, foundItems: 0, unknownBarcodes: 0, scans: [] });
    fixture.detectChanges();
    const field = fixture.debugElement.query(By.directive(KeyboardWedgeScannerDirective));
    expect(field).toBeTruthy();
    expect((field.nativeElement as HTMLInputElement).getAttribute('name')).toBe('barcode');
  });

  it('submits a wedge-detected barcode as a scan and reports the result', fakeAsync(() => {
    [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')]
      .find(button => button.textContent?.includes('گزارش'))!
      .click();
    fixture.detectChanges();
    http.expectOne(`${base}/3/report`).flush({ session: SESSION, totalScans: 0, foundItems: 0, unknownBarcodes: 0, scans: [] });
    fixture.detectChanges();
    tick(10);

    const component = fixture.componentInstance as unknown as { handleWedgeScan(value: string): void };
    component.handleWedgeScan('9786001234567');
    const posted = http.expectOne(`${base}/3/scan`);
    expect(posted.request.body).toEqual({ barcode: '9786001234567' });
    posted.flush({ scanId: 9, found: true });
    fixture.detectChanges();
    http.expectOne(`${base}/3/report`).flush({
      session: SESSION,
      totalScans: 1,
      foundItems: 1,
      unknownBarcodes: 0,
      scans: [{ id: 9, barcode: '9786001234567', bookItemId: 5, scannedAt: '2026-01-01T10:00:00' }],
    });
    tick(10);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('9786001234567');
    expect(el.textContent).toContain('نسخه 5');
    expect(el.textContent).toContain('نسخه اسکن شد');
  }));
});
