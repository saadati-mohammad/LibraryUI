import { MoneyInputComponent } from './money-input.component';

describe('MoneyInputComponent (row 105)', () => {
  it('accepts Persian digits, exposes a numeric amount and groups on format', () => {
    const component = new MoneyInputComponent();
    const seen: Array<number | null> = [];
    component.registerOnChange(value => seen.push(value));
    component.onInput('۱۲۳۴۵۶۷');
    expect(component.amount()).toBe(1234567);
    expect(seen).toEqual([1234567]);
    component.format();
    expect(component.display()).toBe('1,234,567');
  });

  it('clears to null for empty input and validates required', () => {
    const component = new MoneyInputComponent();
    component.required = true;
    component.onInput('');
    expect(component.amount()).toBeNull();
    expect(component.validate({ value: null } as never)).toEqual({ required: true });
    component.writeValue(5000);
    expect(component.validate({ value: 5000 } as never)).toBeNull();
    expect(component.display()).toBe('5,000');
  });
});
