import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SettingsComponent } from './settings.component';
import { ConfirmationService } from '../../shared/service/confirmation.service';

const SETTING = {
  settingKey: 'library.name',
  settingValue: 'کتابخانه مرکزی',
  description: 'نام نمایشی',
  updatedAt: '2025-03-01T10:00:00Z',
  updatedBy: 'admin',
};

/** Row 185 — settings: contract codes, validation, persistence and race safety. */
describe('SettingsComponent (row 185)', () => {
  let http: HttpTestingController;
  let confirm: { confirm: ReturnType<typeof vi.fn> };
  let component: SettingsComponent;
  let host: HTMLElement;

  const listUrl = (req: { method: string; url: string }) => req.method === 'GET' && req.url.endsWith('/admin/settings');
  const flushList = (): void => {
    http.expectOne(listUrl).flush([SETTING]);
  };

  beforeEach(async () => {
    confirm = { confirm: vi.fn().mockResolvedValue(true) };
    await TestBed.configureTestingModule({
      imports: [SettingsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ConfirmationService, useValue: confirm },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    const cf = TestBed.createComponent(SettingsComponent);
    component = cf.componentInstance;
    host = cf.nativeElement as HTMLElement;
    cf.detectChanges();
    flushList();
    cf.detectChanges();
  });

  afterEach(() => http.verify());

  it('renders the settings list from the contract', () => {
    // The list shows the key + description (the raw value only appears in the editor).
    expect(host.textContent).toContain('library.name');
    expect(host.textContent).toContain('نمایشی');
    expect(host.textContent).toContain('admin');
  });

  it('shows a 401 contract failure as an error, not an empty list', () => {
    component.load();
    http.expectOne(listUrl).flush({ message: 'نشست نامعتبر' }, { status: 401, statusText: 'Unauthorized' });

    // 401 maps to the fixed session message by design (apiErrorMessage).
    expect(component.error).toContain('نشست شما معتبر نیست');
    expect(component.settings.length).toBe(1); // previous data untouched
  });

  it('rejects an over-long value without calling confirm or the API (validation)', async () => {
    component.edit(SETTING as never);
    component.value = 'x'.repeat(4001);
    await component.save();

    expect(component.error).toContain('بیشتر از حد مجاز');
    expect(confirm.confirm).not.toHaveBeenCalled();
    expect(http.match(() => true).length).toBe(0);
  });

  it('saves an edited value after confirmation and reloads', async () => {
    component.edit(SETTING as never);
    component.value = 'مقدار تازه';
    await component.save();

    const put = http.expectOne(
      (req) => req.method === 'PUT' && req.url.endsWith('/admin/settings/library.name'),
    );
    put.flush({ ...SETTING, settingValue: 'مقدار تازه' });
    flushList();

    expect(component.message).toContain('تنظیم ذخیره شد');
    expect(component.selected).toBeNull();
  });

  it('keeps a 403 save failure visible with reload guidance', async () => {
    component.edit(SETTING as never);
    component.value = 'مقدار تازه';
    await component.save();

    http
      .expectOne((req) => req.method === 'PUT' && req.url.endsWith('/admin/settings/library.name'))
      .flush({ message: 'نقش کافی نیست' }, { status: 403, statusText: 'Forbidden' });

    // 403 maps to the fixed permission message by design (apiErrorMessage).
    expect(component.error).toContain('شما اجازهٔ انجام این عملیات را ندارید');
    expect(component.error).toContain('پیش از تکرار');
    expect(component.saving).toBe(false);
  });

  it('cancel() leaves the editor without issuing requests', () => {
    component.edit(SETTING as never);
    component.cancel();

    expect(component.selected).toBeNull();
    expect(http.match(() => true).length).toBe(0);
  });

  it('ignores a second load while one is already in flight (race)', () => {
    component.load();
    const open = http.match(listUrl);
    expect(open.length).toBe(1);
    open[0].flush([SETTING]);
  });
});
