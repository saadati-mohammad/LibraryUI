import { TestBed, ComponentFixture } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MemberSummaryComponent } from './member-summary.component';

const SUMMARY = {
  person: { id: 7, firstName: 'زهرا', lastName: 'کریمی', active: true, membershipType: 'STANDARD' },
  activeLoans: 2,
  overdueLoans: 1,
  activeReservations: 1,
  outstandingFineAmount: 5000,
  blocked: false,
  recentLoans: [{ id: 3, bookTitle: 'کیمیاگر', status: 'ON_LOAN', dueDate: '2025-03-15', renewalCount: 0, lastRenewedAt: null }],
  outstandingFines: [{ id: 9, reason: 'دیرکرد', outstandingAmount: 5000, currency: 'ریال', status: 'OUTSTANDING' }],
};

/** Row 185 — member-summary: contract codes, id validation and stale-response race. */
describe('MemberSummaryComponent (row 185)', () => {
  let http: HttpTestingController;
  let component: MemberSummaryComponent;
  let fixture: ComponentFixture<MemberSummaryComponent>;
  let host: HTMLElement;
  let params: Subject<ParamMap>;

  const summaryUrl = (req: { method: string; url: string }) => req.method === 'GET' && req.url.endsWith('/summary');

  beforeEach(async () => {
    params = new Subject<ParamMap>();
    await TestBed.configureTestingModule({
      imports: [MemberSummaryComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        // RouterLink in the template needs a Router; the ActivatedRoute mock
        // below only supplies paramMap for the component itself.
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: params } },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MemberSummaryComponent);
    component = fixture.componentInstance;
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('loads and renders the summary for a valid route id', () => {
    params.next(convertToParamMap({ id: '7' }));

    const req = http.expectOne((r) => summaryUrl(r) && r.url.includes('/persons/7/summary'));
    req.flush(SUMMARY);
    fixture.detectChanges();

    expect(host.textContent).toContain('زهرا');
    expect(host.textContent).toContain('کیمیاگر');
    // Row 180: the 50-recent-reservations limit must be visible in the UI.
    expect(host.textContent).toContain('۵۰ رزرو اخیر');
    expect(component.error).toBe('');
  });

  it('rejects an invalid id without any request', () => {
    params.next(convertToParamMap({ id: 'abc' }));

    expect(component.error).toContain('شناسه عضو معتبر نیست');
    expect(http.match(() => true).length).toBe(0);
  });

  it('shows a 404 contract failure with the backend message', () => {
    params.next(convertToParamMap({ id: '7' }));
    http
      .expectOne((r) => summaryUrl(r))
      .flush({ message: 'عضو یافت نشد' }, { status: 404, statusText: 'Not Found' });

    expect(component.error).toContain('عضو یافت نشد');
    expect(component.loading).toBe(false);
  });

  it('shows a 403 contract failure for a forbidden member', () => {
    params.next(convertToParamMap({ id: '7' }));
    http
      .expectOne((r) => summaryUrl(r))
      .flush({ message: 'دسترسی غیرمجاز' }, { status: 403, statusText: 'Forbidden' });

    // 403 maps to the fixed permission message by design (apiErrorMessage).
    expect(component.error).toContain('شما اجازهٔ انجام این عملیات را ندارید');
  });

  it('drops a stale in-flight response when the route id changes (race)', () => {
    params.next(convertToParamMap({ id: '7' }));
    const first = http.expectOne((r) => summaryUrl(r) && r.url.includes('/persons/7/summary'));

    params.next(convertToParamMap({ id: '8' }));
    const second = http.expectOne((r) => summaryUrl(r) && r.url.includes('/persons/8/summary'));
    // The superseded request is cancelled — it can never clobber the newer one.
    expect(first.cancelled).toBe(true);

    second.flush({ ...SUMMARY, person: { ...SUMMARY.person, id: 8, firstName: 'مریم' } });
    fixture.detectChanges();

    expect(component.summary?.person.id).toBe(8);
    expect(host.textContent).toContain('مریم');
    expect(host.textContent).not.toContain('زهرا');
  });
});
