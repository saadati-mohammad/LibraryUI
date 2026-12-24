import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { DateInputComponent } from './date-input.component';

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
