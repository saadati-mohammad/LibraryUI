import { FormControl } from '@angular/forms';
import { notFutureDate, notPastDate } from './date.util';

describe('calendar-day validators', () => {
  it('accepts today and rejects tomorrow for a not-future date', () => {
    const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const today = new Date();
    const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    expect(notFutureDate(new FormControl(iso(today)))).toBeNull();
    expect(notFutureDate(new FormControl(iso(tomorrow)))).toEqual({ notFutureDate: true });
    expect(notPastDate(new FormControl(iso(today)))).toBeNull();
  });
});
