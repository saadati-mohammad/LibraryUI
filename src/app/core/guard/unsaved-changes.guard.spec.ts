import { TestBed } from '@angular/core/testing';
import { ConfirmationService } from '../../shared/service/confirmation.service';
import { UnsavedChangesAware, unsavedChangesGuard } from './unsaved-changes.guard';

describe('unsavedChangesGuard (row 120)', () => {
  const confirm = vi.fn<(data: unknown) => Promise<boolean>>();

  beforeEach(() => {
    confirm.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: ConfirmationService, useValue: { confirm } }],
    });
  });

  const run = (component: UnsavedChangesAware | null): Promise<unknown> =>
    Promise.resolve(TestBed.runInInjectionContext(() =>
      unsavedChangesGuard(component as UnsavedChangesAware, null as never, null as never, null as never)));

  it('lets clean components leave without prompting', async () => {
    await expect(run({ hasUnsavedChanges: () => false })).resolves.toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('blocks navigation when the user cancels the prompt', async () => {
    confirm.mockResolvedValue(false);
    await expect(run({ hasUnsavedChanges: () => true })).resolves.toBe(false);
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({
      title: 'تغییرات ذخیره‌نشده',
      confirmLabel: 'ترک صفحه',
      cancelLabel: 'ادامه ویرایش',
    }));
  });

  it('allows navigation when the user confirms discarding', async () => {
    confirm.mockResolvedValue(true);
    await expect(run({ hasUnsavedChanges: () => true, unsavedChangesMessage: 'پیام سفارشی' })).resolves.toBe(true);
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ message: 'پیام سفارشی' }));
  });

  it('treats a missing component as clean', async () => {
    await expect(run(null)).resolves.toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });
});
