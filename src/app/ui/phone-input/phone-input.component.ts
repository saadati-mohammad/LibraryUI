import { ChangeDetectionStrategy, Component, forwardRef, Input, signal } from '@angular/core';
import { AbstractControl, ControlValueAccessor, NG_VALIDATORS, NG_VALUE_ACCESSOR, ValidationErrors, Validator } from '@angular/forms';
import { isValidIranianMobile, normalizePhone } from '../../core/util/persian-text.util';

/**
 * Phone-number input (row 105): Latin-digit entry with dir="ltr"; the value is
 * normalized on blur (Persian digits, spaces and +98/0098 prefixes collapse).
 */
@Component({
  selector: 'app-phone-input',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => PhoneInputComponent), multi: true }, { provide: NG_VALIDATORS, useExisting: forwardRef(() => PhoneInputComponent), multi: true }],
  template: `
    @if (label) { <label [attr.for]="fieldId()">{{ label }}</label> }
    <input [id]="fieldId()" [name]="name || null" type="tel" dir="ltr" inputmode="tel" enterkeyhint="next"
      autocomplete="tel" [value]="value()" [disabled]="disabled()" [required]="required"
      [attr.maxlength]="maxLength || null" [attr.placeholder]="placeholder"
      [attr.aria-invalid]="showError ? true : null" [attr.aria-describedby]="describedBy || null"
      (input)="setValue($any($event.target).value)" (blur)="normalize(); onTouched()" />
    @if (hint) { <small class="hint">{{ hint }}</small> }
    @if (showError && errorText) { <small class="field-error" role="alert">{{ errorText }}</small> }
  `,
  styles: [`
    :host { display: grid; gap: .35rem; min-width: 0; }
    label { font-weight: 600; }
    input { min-height: var(--app-space-12); min-width: 0; width: 100%; box-sizing: border-box; padding: 0 var(--app-space-3); text-align: left; }
    .hint { color: var(--app-text-muted); }
    .field-error { color: var(--app-danger-text); font-weight: 600; }
  `],
})
export class PhoneInputComponent implements ControlValueAccessor, Validator {
  @Input() id = '';
  @Input() name = '';
  @Input() label = '';
  @Input() hint = '';
  @Input() errorText = '';
  @Input() describedBy = '';
  @Input() placeholder = '';
  @Input() required = false;
  @Input() maxLength = 0;
  @Input() showError = false;

  /** Suffixed inner id — see PasswordFieldComponent.fieldId. */
  fieldId(): string | null { return this.id ? `${this.id}-input` : null; }

  readonly value = signal('');
  readonly disabled = signal(false);
  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  setValue(next: string): void { this.value.set(next); this.onChange(next); }
  normalize(): void {
    const normalized = normalizePhone(this.value());
    if (normalized !== this.value()) this.setValue(normalized);
  }
  onBlur(): void { this.onTouched(); }

  writeValue(value: string | null): void { this.value.set(value ?? ''); }
  registerOnChange(fn: (value: string) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void { this.disabled.set(disabled); }

  validate(control: AbstractControl<string | null>): ValidationErrors | null {
    const value = control.value ?? '';
    if (this.required && !value) return { required: true };
    if (value && this.required && !isValidIranianMobile(normalizePhone(value))) return { phone: true };
    return null;
  }
  registerOnValidatorChange(fn: () => void): void { this.onValidatorChange = fn; }
  private onValidatorChange: () => void = () => undefined;
}
