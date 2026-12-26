import { PasswordFieldComponent } from './password-field.component';

describe('PasswordFieldComponent (row 105)', () => {
  function create(): PasswordFieldComponent {
    const component = new PasswordFieldComponent();
    component.minLength = 12;
    component.required = true;
    return component;
  }

  it('reports required and minlength errors through NG_VALIDATORS validate()', () => {
    const component = create();
    expect(component.validate({ value: '' } as never)).toEqual({ required: true });
    expect(component.validate({ value: 'abc' } as never)).toEqual({ minlength: { requiredLength: 12, actualLength: 3 } });
    expect(component.validate({ value: 'abcdefghijkl' } as never)).toBeNull();
  });

  it('computes strength and requirement flags', () => {
    const component = create();
    component.setValue('abc');
    expect(component.lengthOk()).toBe(false);
    expect(component.strength()).toBe(0);

    component.setValue('Abcdefgh1234');
    expect(component.lengthOk()).toBe(true);
    expect(component.letterAndDigit()).toBe(true);
    expect(component.symbolOrCase()).toBe(true);
    expect(component.strength()).toBe(4);
    expect(component.strengthLabel()).toBe('قوی');
  });

  it('pushes typed values to the registered onChange callback', () => {
    const component = create();
    const seen: string[] = [];
    component.registerOnChange(value => seen.push(value));
    component.setValue('secret-value');
    expect(seen).toEqual(['secret-value']);
    expect(component.value()).toBe('secret-value');
  });
});
