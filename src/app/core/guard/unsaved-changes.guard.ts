import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { ConfirmationService } from '../../shared/service/confirmation.service';

/**
 * Row 120: components hosting long forms implement this contract; the guard
 * (attached via `canDeactivate` on their routes) asks before discarding
 * unsaved edits. Clean components navigate away without any prompt.
 */
export interface UnsavedChangesAware {
  hasUnsavedChanges(): boolean;
  /** Optional override for the confirmation message. */
  unsavedChangesMessage?: string;
}

export const unsavedChangesGuard: CanDeactivateFn<UnsavedChangesAware> = (component) => {
  if (!component || !component.hasUnsavedChanges()) return true;
  const confirmation = inject(ConfirmationService);
  return confirmation.confirm({
    title: 'تغییرات ذخیره‌نشده',
    message: component.unsavedChangesMessage
      ?? 'تغییراتی در فرم جاری ثبت نشده است. با ترک این صفحه تغییرات از دست می‌روند. ادامه می‌دهید؟',
    confirmLabel: 'ترک صفحه',
    cancelLabel: 'ادامه ویرایش',
  });
};
