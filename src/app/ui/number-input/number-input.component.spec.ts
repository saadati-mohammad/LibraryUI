import { NumberInputComponent } from './number-input.component';

describe('NumberInputComponent (row 105)', () => {
  it('parses Persian digits to a number value', () => {
    const component = new NumberInputComponent();
    const seen: Array<number | null> = [];
    component.registerOnChange(value => seen.push(value));
    component.onInput('۴۲');
    expect(seen).toEqual([42]);
    component.onInput('');
    expect(seen).toEqual([42, null]);
  });

  it('enforces min/max bounds in validate()', () => {
    const component = new NumberInputComponent();
    component.min = 1;
    component.max = 10;
    expect(component.validate({ value: 0 } as never)).toEqual({ min: { min: 1, actual: 0 } });
    expect(component.validate({ value: 11 } as never)).toEqual({ max: { max: 10, actual: 11 } });
    expect(component.validate({ value: 5 } as never)).toBeNull();
  });
});
