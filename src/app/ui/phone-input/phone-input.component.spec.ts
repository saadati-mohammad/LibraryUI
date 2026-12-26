import { PhoneInputComponent } from './phone-input.component';

describe('PhoneInputComponent (row 105)', () => {
  it('normalizes Persian digits and +98 prefix on blur', () => {
    const component = new PhoneInputComponent();
    component.setValue('+98 ۰۹۱۲ ۳۴۵ ۶۷۸۹');
    component.normalize();
    expect(component.value()).toBe('09123456789');
  });

  it('validates required Iranian mobile numbers', () => {
    const component = new PhoneInputComponent();
    component.required = true;
    expect(component.validate({ value: '' } as never)).toEqual({ required: true });
    expect(component.validate({ value: '09123456789' } as never)).toBeNull();
    expect(component.validate({ value: '123' } as never)).toEqual({ phone: true });
  });
});
