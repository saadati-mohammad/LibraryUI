import { FormControl } from '@angular/forms';
import { notFutureDate, notPastDate } from './date.util';

describe('calendar-day validators', () => {
  const tehranIso = (date: Date): string => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const value = (type: string): string => parts.find(part => part.type === type)?.value ?? '';
    return `${value('year')}-${value('month')}-${value('day')}`;
  };

  it('accepts today and rejects tomorrow for a not-future date', () => {
    const today = tehranIso(new Date());
    const tomorrowInstant = new Date(Date.parse(`${today}T12:00:00.000Z`) + 86_400_000);
    const tomorrow = tehranIso(tomorrowInstant);

    expect(notFutureDate(new FormControl(today))).toBeNull();
    expect(notFutureDate(new FormControl(tomorrow))).toEqual({ notFutureDate: true });
    expect(notPastDate(new FormControl(today))).toBeNull();
  });
});
