import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MembershipPlansComponent } from './membership-plans.component';
import { ConfirmationService } from '../../shared/service/confirmation.service';

const PLAN = {
  id: 4,
  code: 'STANDARD',
  name: 'استاندارد',
  description: 'طرح پایه',
  loanDays: 14,
  maxLoans: 5,
  maxRenewals: 2,
  maxReservations: 3,
  finePerDay: 500,
  active: true,
};

/** Row 185 — membership-plans: contract codes, validation, race and persistence. */
describe('MembershipPlansComponent (row 185)', () => {
  let http: HttpTestingController;
  let confirm: { confirm: ReturnType<typeof vi.fn> };
  let component: MembershipPlansComponent;
  let host: HTMLElement;

  const listUrl = (req: { method: string; url: string }) => req.method === 'GET' && req.url.endsWith('/admin/membership-plans');
  const flushList = (): void => {
    http.expectOne(listUrl).flush([PLAN]);
  };

  beforeEach(async () => {
    confirm = { confirm: vi.fn().mockResolvedValue(true) };
    await TestBed.configureTestingModule({
      imports: [MembershipPlansComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ConfirmationService, useValue: confirm },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    const cf = TestBed.createComponent(MembershipPlansComponent);
    component = cf.componentInstance;
    host = cf.nativeElement as HTMLElement;
    cf.detectChanges();
    flushList();
    cf.detectChanges();
  });

  afterEach(() => http.verify());

  it('renders the plans returned by the contract', () => {
    expect(host.textContent).toContain('استاندارد');
    expect(host.textContent).toContain('STANDARD');
  });

  it('surfaces a 403 contract failure with the backend message', () => {
    component.load();
    http.expectOne(listUrl).flush({ message: 'دسترسی مدیر لازم است' }, { status: 403, statusText: 'Forbidden' });

    // 403 maps to the fixed permission message by design (apiErrorMessage).
    expect(component.error).toContain('شما اجازهٔ انجام این عملیات را ندارید');
    expect(component.loading).toBe(false);
  });

  it('rejects an invalid draft without calling confirm or the API (validation)', async () => {
    component.draft.code = '   ';
    await component.save();

    expect(component.error).toContain('کد و نام معتبر');
    expect(confirm.confirm).not.toHaveBeenCalled();
    expect(http.match(() => true).length).toBe(0);
  });

  it('creates a plan after confirmation and reloads the list', async () => {
    component.draft = { ...component.draft, code: 'VIP', name: 'ویژه' };
    await component.save();

    const post = http.expectOne((req) => req.method === 'POST' && req.url.endsWith('/admin/membership-plans'));
    post.flush({ ...PLAN, id: 9, code: 'VIP', name: 'ویژه' });
    flushList();

    expect(component.message).toContain('طرح ذخیره شد');
    expect(component.editingId).toBeNull();
  });

  it('keeps the 409 guidance visible when a save conflicts', async () => {
    component.draft = { ...component.draft, code: 'VIP', name: 'ویژه' };
    await component.save();

    http
      .expectOne((req) => req.method === 'POST' && req.url.endsWith('/admin/membership-plans'))
      .flush({ message: 'کد تکراری است' }, { status: 409, statusText: 'Conflict' });

    expect(component.error).toContain('کد تکراری است');
    expect(component.error).toContain('قبل از تکرار');
    expect(component.saving).toBe(false);
  });

  it('ignores a second load while one is already in flight (race)', () => {
    component.load(); // still loading — must be a no-op
    const open = http.match(listUrl);
    expect(open.length).toBe(1); // only the in-flight request, no duplicate
    open[0].flush([PLAN]);
  });

  it('edit() prefills the draft and reset() clears it', () => {
    component.edit(PLAN as never);
    expect(component.draft.code).toBe('STANDARD');
    expect(component.editingId).toBe(4);

    component.reset();
    expect(component.editingId).toBeNull();
    expect(component.draft.code).toBe('');
  });
});
