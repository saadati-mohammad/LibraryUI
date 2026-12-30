import { Injectable, inject } from '@angular/core';
import { AbstractControl, FormBuilder, FormGroup, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { isoDate, notFutureDate } from '../../core/util/date.util';
import { isValidNationalCode, toEnglishDigits } from '../../core/util/persian-text.util';

/** Owns member form schemas so the page component can focus on member workflows. */
@Injectable({ providedIn: 'root' })
export class PersonFormFactory {
  private readonly formBuilder = inject(FormBuilder);

  createEditorForm(): FormGroup {
    return this.formBuilder.group({
      firstName: ['', Validators.required],
      lastName: ['', Validators.required],
      email: ['', [Validators.required, Validators.email]],
      nationalId: ['', [Validators.required, nationalCodeValidator]],
      phone: [''],
      birthDate: [null, [isoDate, notFutureDate]],
      membershipType: [''],
      membershipPlanId: [null as number | null],
      membershipPlanSpecified: [true],
      address: [''],
      notes: [''],
      active: [true, Validators.required],
      // Null signals that an existing profile picture should be removed.
      profilePicture: [null as File | null],
    });
  }

  createFiltersForm(): FormGroup {
    return this.formBuilder.group({
      firstName: [''],
      lastName: [''],
      email: [''],
      phone: [''],
      nationalId: [''],
      membershipType: [''],
      address: [''],
      membershipDateFrom: ['', isoDate],
      membershipDateTo: ['', isoDate],
      // Soft-deleted members stay hidden unless explicitly requested.
      active: [true],
    }, { validators: membershipDateRange });
  }

  createImportForm(): FormGroup {
    return this.formBuilder.group({ excelFile: [null as File | null] });
  }
}


/** Prevent an inverted membership-date interval before it reaches the API. */
const membershipDateRange: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const from = String(control.get('membershipDateFrom')?.value ?? '');
  const to = String(control.get('membershipDateTo')?.value ?? '');
  return from && to && from > to ? { membershipDateRange: true } : null;
};


/** Accept Persian/Arabic digits but always validate the canonical Iranian checksum. */
const nationalCodeValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const value = toEnglishDigits(String(control.value ?? '')).trim();
  return !value || isValidNationalCode(value) ? null : { nationalCode: true };
};
