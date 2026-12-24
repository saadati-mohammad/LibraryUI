import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FinesComponent } from './fines.component';
import { ConfirmationService } from '../../shared/service/confirmation.service';

const FINE = {
  id: 7,
  personId: 3,
  personName: 'زهرا کریمی',
  loanId: null,
  amount: 1000,
  paidAmount: 0,
  outstandingAmount: 1000,
  currency: 'ریال',
  reason: 'دیرکرد',
  status: 'OUTSTANDING',
  createdAt: '2025-03-01T10:00:00Z',
};

/**
 * Row 167: a rejected payment/waiver keeps BOTH the definitive error and the
 * "outcome unknown" state visible — including the in-panel reconciliation
 * banner — until the user acknowledges it; a failed refresh must not wipe
 * either message.
 */
describe('FinesComponent uncertainty handling (row 167)', () => {
  let fixture: ComponentFixture<FinesComponent>;
  let component: FinesComponent;
  let http: HttpTestingController;

  const flushInitialList = (): void => {
    http
      .expectOne((req) => req.method === 'GET' && req.url.endsWith('/fines') && req.params.has('page'))
      .flush({ content: [], totalPages: 0, totalElements: 0, size: 20, number: 0 });
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FinesComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: ConfirmationService, useValue: { confirm: vi.fn().mockResolvedValue(true) } },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(FinesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    flushInitialList();
  });

  afterEach(() => http.verify());

  const selectFine = (): void => {
    component.select(FINE as never);
    http.expectOne((req) => req.url.endsWith('/payments')).flush([]);
    http.expectOne((req) => req.url.endsWith('/ledger')).flush([]);
  };

  const failPayment = async (): Promise<void> => {
    selectFine();
    await component.pay();
    http
      .expectOne((req) => req.method === 'POST' && req.url.endsWith('/pay'))
      .flush({ message: 'پرداخت ناموفق بود' }, { status: 500, statusText: 'Server Error' });
  };

  it('keeps the error, the unknown-outcome flag and the open detail panel after a failed pay + refresh', async () => {
    await failPayment();

    expect(component.uncertainFineId).toBe(FINE.id);
    expect(component.error).not.toBe('');
    // The detail panel must stay open so the reconciliation banner remains reachable.
    expect(component.selected).not.toBeNull();

    // The automatic refresh succeeds…
    http
      .expectOne((req) => req.method === 'GET' && req.url.endsWith('/fines') && req.params.has('page'))
      .flush({ content: [], totalPages: 0, totalElements: 0, size: 20, number: 0 });

    // …but neither the definitive error nor the uncertain flag is wiped by it.
    expect(component.error).not.toBe('');
    expect(component.uncertainFineId).toBe(FINE.id);
    expect(component.listError).toBe('');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('نتیجهٔ عملیات قبلی نامشخص است');
  });

  it('keeps the error visible when the follow-up refresh also fails', async () => {
    await failPayment();

    http
      .expectOne((req) => req.method === 'GET' && req.url.endsWith('/fines') && req.params.has('page'))
      .flush('server down', { status: 503, statusText: 'Unavailable' });

    expect(component.listError).not.toBe('');
    expect(component.error).not.toBe('');
    expect(component.uncertainFineId).toBe(FINE.id);
    expect(component.selected).not.toBeNull();
  });

  it('acknowledging reconciliation clears both the flag and the stale error', async () => {
    await failPayment();
    http
      .expectOne((req) => req.method === 'GET' && req.url.endsWith('/fines') && req.params.has('page'))
      .flush({ content: [], totalPages: 0, totalElements: 0, size: 20, number: 0 });

    component.acknowledgeUncertainFine();

    expect(component.uncertainFineId).toBeNull();
    expect(component.error).toBe('');
  });

  it('marks the outcome unknown on a lost response (network error) and shows guidance', async () => {
    selectFine();
    await component.pay();
    http
      .expectOne((req) => req.method === 'POST' && req.url.endsWith('/pay'))
      .error(new ProgressEvent('error'));

    // The error handler kicks off a refresh; consume it so verify() stays clean.
    http
      .expectOne((req) => req.method === 'GET' && req.url.endsWith('/fines') && req.params.has('page'))
      .flush({ content: [], totalPages: 0, totalElements: 0, size: 20, number: 0 });

    expect(component.uncertainFineId).toBe(FINE.id);
    expect(component.error).toContain('پیش از تلاش مجدد');
    expect(component.selected).not.toBeNull();
  });

  it('marks the create outcome unknown when its response is lost', () => {
    component.personId = 3;
    component.amount = 500;
    component.create();

    http
      .expectOne((req) => req.method === 'POST' && req.url.endsWith('/fines'))
      .error(new ProgressEvent('error'));

    expect(component.uncertainCreate).toBe(true);
    expect(component.error).toContain('پیش از تکرار');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('نتیجهٔ ثبت پیشین نامشخص است');
  });
});
