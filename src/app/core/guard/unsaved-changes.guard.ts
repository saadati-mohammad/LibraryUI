import { inject, Injector } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';

/**
 * Row 120: components hosting long forms implement this contract; the guard
 * (attached via `canDeactivate` on their routes) asks before discarding
 * unsaved edits. Clean components navigate away without any prompt.
 *
 * The confirmation service is loaded lazily on purpose: this guard sits in
 * the eager routes file, and a static import would drag MatDialog (and its
 * CDK overlay/a11y graph) into the initial bundle.
 */
export interface UnsavedChangesAware {
  hasUnsavedChanges(): boolean;
  /** Optional override for the confirmation message. */
  unsavedChangesMessage?: string;
}

export const unsavedChangesGuard: CanDeactivateFn<UnsavedChangesAware> = async (component) => {
  if (!component || !component.hasUnsavedChanges()) return true;
  const injector = inject(Injector);
  const { ConfirmationService } = await import('../../shared/service/confirmation.service');
  const confirmation = injector.get(ConfirmationService);
  return confirmation.confirm({
    title: 'تغییرات ذخیره‌نشده',
    message: component.unsavedChangesMessage
      ?? 'تغییراتی در فرم جاری ثبت نشده است. با ترک این صفحه تغییرات از دست می‌روند. ادامه می‌دهید؟',
    confirmLabel: 'ترک صفحه',
    cancelLabel: 'ادامه ویرایش',
  });
};
