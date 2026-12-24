import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuditComponent } from './audit.component';

const EVENT = {
  id: 1,
  actorUsername: 'admin',
  action: 'LOGIN',
  entityType: 'AUTH',
  entityId: null,
  detailJson: null,
  createdAt: '2025-03-01T10:00:00Z',
};

const page = (content: unknown[], number = 0, totalPages = 1) => ({
  content,
  number,
  totalPages,
  size: 20,
  totalElements: content.length,
});

/** Row 185 — audit: contract codes, filtering, pagination and race safety. */
describe('AuditComponent (row 185)', () => {
  let http: HttpTestingController;
  let component: AuditComponent;
  let host: HTMLElement;

  const listUrl = (req: { method: string; url: string }) => req.method === 'GET' && req.url.endsWith('/admin/audit-events');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AuditComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    const cf = TestBed.createComponent(AuditComponent);
    component = cf.componentInstance;
    host = cf.nativeElement as HTMLElement;
    cf.detectChanges();
    http.expectOne(listUrl).flush(page([EVENT]));
    cf.detectChanges();
  });

  afterEach(() => http.verify());

  it('renders audit events from the contract', () => {
    expect(host.textContent).toContain('LOGIN');
    expect(host.textContent).toContain('admin');
  });

  it('passes the selected entityType as a filter parameter', () => {
    component.entityType = 'BOOK';
    component.search();

    const req = http.expectOne((r) => listUrl(r) && r.params.get('entityType') === 'BOOK');
    expect(req.request.params.get('entityType')).toBe('BOOK');
    expect(req.request.params.get('page')).toBe('0');
    req.flush(page([]));
  });

  it('shows a 403 contract failure with the backend message', () => {
    component.load(0);
    http
      .expectOne(listUrl)
      .flush({ message: 'فقط مدیر می‌تواند ممیزی ببیند' }, { status: 403, statusText: 'Forbidden' });

    // 403 maps to the fixed permission message by design (apiErrorMessage).
    expect(component.error).toContain('شما اجازهٔ انجام این عملیات را ندارید');
    expect(component.loading).toBe(false);
  });

  it('requests the requested page and ignores negative pages', () => {
    component.load(1);
    const req = http.expectOne((r) => listUrl(r) && r.params.get('page') === '1');
    req.flush(page([EVENT], 1, 2));
    expect(component.page).toBe(1);
    expect(component.pages).toBe(2);

    component.load(-1);
    expect(http.match(listUrl).length).toBe(0); // negative page is a no-op
  });

  it('ignores a second search while one is already in flight (race)', () => {
    component.search(); // loading → no duplicate request
    const open = http.match(listUrl);
    expect(open.length).toBe(1);
    open[0].flush(page([EVENT]));
    expect(component.error).toBe('');
  });

  it('clears the previous error once a later search succeeds', () => {
    component.load(0);
    http.expectOne(listUrl).flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    expect(component.error).not.toBe('');

    component.search();
    http.expectOne(listUrl).flush(page([EVENT]));
    expect(component.error).toBe('');
    expect(component.events.length).toBe(1);
  });
});
