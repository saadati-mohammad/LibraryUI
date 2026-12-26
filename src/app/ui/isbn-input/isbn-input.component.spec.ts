import { IsbnInputComponent } from './isbn-input.component';

describe('IsbnInputComponent (row 105)', () => {
  it('shows the ISBN-10 counterpart for a valid ISBN-13', () => {
    const component = new IsbnInputComponent();
    component.setValue('9780306406157');
    expect(component.counterpart()).toBe('0306406152');
  });

  it('shows the ISBN-13 counterpart for a valid ISBN-10 with separators', () => {
    const component = new IsbnInputComponent();
    component.setValue('0-306-40615-2');
    expect(component.counterpart()).toBe('9780306406157');
  });

  it('flags checksum-invalid values and strips separators on normalize', () => {
    const component = new IsbnInputComponent();
    component.required = true;
    expect(component.validate({ value: '9780306406158' } as never)).toEqual({ isbn: true });
    component.setValue('978 030 640 6157');
    component.normalize();
    expect(component.value()).toBe('9780306406157');
  });
});
