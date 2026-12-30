import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * Calendar-date validators for ISO yyyy-MM-dd values shared by native date
 * inputs and the backend LocalDate fields. Validation is independent of the
 * visitor's timezone; the library's operating calendar is Asia/Tehran.
 */

export function currentTehranDateIso(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const value = (type: string): string => parts.find(part => part.type === type)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

/** True only for a real Gregorian calendar date in the exact ISO shape. */
export function parseIsoDate(value: unknown): Date | null {
  if (typeof value !== 'string' || !/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return null;
  const [yearText, monthText, dayText] = value.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(0);
  date.setUTCHours(12, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return date;
}

/** Validator: the value must be empty or a real calendar date. */
export const isoDate: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const value = control.value;
  if (value === null || value === undefined || value === '') return null;
  return parseIsoDate(value) ? null : { isoDate: true };
};

/** Validator: the value must be empty or today-or-earlier in the Tehran calendar. */
export const notFutureDate: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const value = control.value;
  if (value === null || value === undefined || value === '') return null;
  if (!parseIsoDate(value)) return { isoDate: true };
  return String(value) <= currentTehranDateIso() ? null : { notFutureDate: true };
};

/** Validator: the value must be empty or today-or-later in the Tehran calendar. */
export const notPastDate: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const value = control.value;
  if (value === null || value === undefined || value === '') return null;
  if (!parseIsoDate(value)) return { isoDate: true };
  return String(value) >= currentTehranDateIso() ? null : { notPastDate: true };
};
