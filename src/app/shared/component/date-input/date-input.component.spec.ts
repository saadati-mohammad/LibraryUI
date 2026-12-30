import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { toGregorian, toJalaali } from 'jalaali-js';
import { DateInputComponent, DateRangeValue } from './date-input.component';

@Component({ changeDetection: ChangeDetectionStrategy.Eager, imports: [ReactiveFormsModule, DateInputComponent], template: `<app-date-input [formControl]="date" [max]="max"/>` })
class Host {
  date = new FormControl<string | null>('2025-01-01');
  max = '2025-12-31';
}

describe('Jalali date input', () => {
  let fixture: ComponentFixture<Host>;
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Host] });
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
  });
  function type(text: string): void {
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = text; input.dispatchEvent(new Event('input')); input.dispatchEvent(new Event('blur')); fixture.detectChanges();
  }
  it('distinguishes invalid typed text from an intentional clear', () => {
    type('not-a-date');
    expect(fixture.componentInstance.date.hasError('jalaliDate')).toBe(true);
    const error = fixture.nativeElement.querySelector('[role=alert]') as HTMLElement;
    expect(error).not.toBeNull();
    expect(fixture.nativeElement.querySelector('input').getAttribute('aria-describedby')).toContain(error.id);
    type('');
    expect(fixture.componentInstance.date.valid).toBe(true);
    expect(fixture.componentInstance.date.value).toBeNull();
  });
  it('validates bounds on typed dates and revalidates when bounds change', () => {
    type('1405/01/01');
    expect(fixture.componentInstance.date.hasError('dateBounds')).toBe(true);
    fixture.componentInstance.max = '2027-12-31'; fixture.detectChanges();
    expect(fixture.componentInstance.date.valid).toBe(true);
  });
  // ردیف ۶۳: پیام خطا فقط پس از تعامل و خطا؛ placeholder نمونه و غیرواقعی است.
  it('row 63: no error before interaction, error only after a real mistake', () => {
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;

    // حالت دست‌نخورده: هیچ پیام خطا یا aria-invalid نمایش داده نمی‌شود.
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeNull();
    expect(input.getAttribute('aria-invalid')).toBeNull();
    // placeholder یک نمونهٔ آشکارا غیرواقعی است، نه تاریخ واقعی.
    expect(input.placeholder).toContain('۱۴۰۵');

    type('1403/13/45');
    expect(fixture.nativeElement.querySelector('[role=alert]')).not.toBeNull();

    type('1404/01/01');
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeNull();
    expect(fixture.componentInstance.date.valid).toBe(true);
  });
});

@Component({ changeDetection: ChangeDetectionStrategy.Eager, imports: [ReactiveFormsModule, DateInputComponent], template: `<app-date-input [formControl]="range" mode="range" inputId="rangeDate"/>` })
class RangeHost {
  range = new FormControl<DateRangeValue | null>(null);
}

@Component({ changeDetection: ChangeDetectionStrategy.Eager, imports: [ReactiveFormsModule, DateInputComponent], template: `<app-date-input [formControl]="when" [showTime]="true" inputId="whenDate"/>` })
class TimeHost {
  when = new FormControl<string | null>(null);
}

@Component({ changeDetection: ChangeDetectionStrategy.Eager, imports: [ReactiveFormsModule, DateInputComponent], template: `<app-date-input [formControl]="day" [holidays]="holidays" [disableHolidays]="true" [disableFridays]="true" inputId="holidayDate"/>` })
class HolidayHost {
  day = new FormControl<string | null>(null);
  holidays: string[] = [];
}

const faDay = (day: number): string => new Intl.NumberFormat('fa-IR', { useGrouping: false }).format(day);
const pad2 = (n: number): string => String(n).padStart(2, '0');
const tehranGregorianToday = (): { gy: number; gm: number; gd: number } => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const part = (type: string): number => Number(parts.find(item => item.type === type)?.value);
  return { gy: part('year'), gm: part('month'), gd: part('day') };
};
const tehranJalaaliToday = () => {
  const today = tehranGregorianToday();
  return toJalaali(today.gy, today.gm, today.gd);
};

function openPicker(fixture: ComponentFixture<unknown>): void {
  (fixture.nativeElement.querySelector('.date-input-trigger') as HTMLButtonElement).click();
  fixture.detectChanges();
}
function dayButton(day: number): HTMLButtonElement {
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('.jalali-picker .day:not(:disabled)')];
  const found = buttons.find(b => (b.getAttribute('aria-label') ?? '').startsWith(`${faDay(day)} `));
  if (!found) throw new Error(`day button ${day} not found`);
  return found;
}

describe('Date input range/time/holidays (row 107)', () => {
  afterEach(() => document.querySelectorAll('.cdk-overlay-pane').forEach(el => el.remove()));

  it('picks a range with two clicks and emits ISO {from,to}', () => {
    TestBed.configureTestingModule({ imports: [RangeHost] });
    const fixture = TestBed.createComponent(RangeHost);
    fixture.detectChanges();
    openPicker(fixture);
    dayButton(5).click(); fixture.detectChanges();
    // Still picking: no value yet, picker stays open.
    expect(fixture.componentInstance.range.value).toBeNull();
    expect(document.querySelector('.jalali-picker')).not.toBeNull();
    dayButton(9).click(); fixture.detectChanges();
    const value = fixture.componentInstance.range.value;
    expect(value).not.toBeNull();
    expect(value!.to > value!.from).toBe(true);
    expect((fixture.nativeElement.querySelector('input') as HTMLInputElement).value).toContain('تا');
  });

  it('orders a reversed range and rejects a typed reversed range', () => {
    TestBed.configureTestingModule({ imports: [RangeHost] });
    const fixture = TestBed.createComponent(RangeHost);
    fixture.detectChanges();
    openPicker(fixture);
    dayButton(20).click(); fixture.detectChanges();
    dayButton(3).click(); fixture.detectChanges();
    const value = fixture.componentInstance.range.value;
    expect(value!.from < value!.to).toBe(true);

    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = '۱۴۰۵/۰۲/۰۱ تا ۱۴۰۵/۰۱/۰۱';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(fixture.componentInstance.range.hasError('dateRangeOrder')).toBe(true);
    expect(fixture.nativeElement.querySelector('[role=alert]')?.textContent).toContain('قبل از تاریخ شروع');
  });

  it('jumps by month and year from the header selects', () => {
    TestBed.configureTestingModule({ imports: [RangeHost] });
    const fixture = TestBed.createComponent(RangeHost);
    fixture.detectChanges();
    openPicker(fixture);
    const yearSelect = document.getElementById('rangeDate-jump-year') as HTMLSelectElement;
    expect(yearSelect).not.toBeNull();
    const nextYear = tehranJalaaliToday().jy + 1;
    yearSelect.value = String(nextYear);
    yearSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(yearSelect.value).toBe(String(nextYear));
    const monthSelect = document.getElementById('rangeDate-jump-month') as HTMLSelectElement;
    monthSelect.value = '1';
    monthSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(document.querySelector('.jalali-picker')?.getAttribute('aria-label')).toContain('فروردین');
  });

  it('composes date-time values and stays open until confirm', () => {
    TestBed.configureTestingModule({ imports: [TimeHost] });
    const fixture = TestBed.createComponent(TimeHost);
    fixture.detectChanges();
    openPicker(fixture);
    const hour = document.querySelector<HTMLSelectElement>('.jalali-picker select[aria-label="ساعت"]')!;
    const minute = document.querySelector<HTMLSelectElement>('.jalali-picker select[aria-label="دقیقه"]')!;
    hour.value = '14'; hour.dispatchEvent(new Event('change'));
    minute.value = '30'; minute.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    dayButton(3).click(); fixture.detectChanges();
    expect(fixture.componentInstance.when.value).toMatch(/T14:30$/);
    expect(document.querySelector('.jalali-picker')).not.toBeNull();
    const confirm = [...document.querySelectorAll<HTMLButtonElement>('.jalali-picker button')].find(b => b.textContent?.includes('تأیید'))!;
    confirm.click(); fixture.detectChanges();
    expect(document.querySelector('.jalali-picker')).toBeNull();
  });

  it('masks typed digits into YYYY/MM/DD while typing', () => {
    TestBed.configureTestingModule({ imports: [TimeHost] });
    const fixture = TestBed.createComponent(TimeHost);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = '140501';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(input.value).toBe('۱۴۰۵/۰۱');
    input.value = '1405/01/02';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.componentInstance.when.value).toMatch(/^\d{4}-\d{2}-\d{2}T00:00$/);
  });

  it('marks holidays, blocks disabled ones, and validates typed Fridays', () => {
    TestBed.configureTestingModule({ imports: [HolidayHost] });
    const fixture = TestBed.createComponent(HolidayHost);
    const now = tehranGregorianToday();
    const todayIso = `${now.gy}-${pad2(now.gm)}-${pad2(now.gd)}`;
    fixture.componentInstance.holidays = [todayIso];
    fixture.detectChanges();
    openPicker(fixture);
    const todayNumber = tehranJalaaliToday().jd;
    const marked = [...document.querySelectorAll<HTMLButtonElement>('.jalali-picker .day')];
    const todayButton = marked.find(b => (b.getAttribute('aria-label') ?? '').startsWith(`${faDay(todayNumber)} `));
    expect(todayButton?.classList.contains('holiday')).toBe(true);
    expect(todayButton?.disabled).toBe(true);

    // First Friday of Farvardin 1405 typed manually must fail holiday validation.
    let fridayText = '';
    for (let d = 1; d <= 7; d++) {
      const g = toGregorian(1405, 1, d);
      if (new Date(g.gy, g.gm - 1, g.gd).getDay() === 5) { fridayText = `1405/01/${pad2(d)}`; break; }
    }
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = fridayText;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(fixture.componentInstance.day.hasError('holiday')).toBe(true);
  });
});
