import { ChangeDetectionStrategy, Component, forwardRef, Input, signal } from '@angular/core';
import { AbstractControl, ControlValueAccessor, NG_VALIDATORS, NG_VALUE_ACCESSOR, ValidationErrors, Validator } from '@angular/forms';
import { toEnglishDigits } from '../../core/util/persian-text.util';

/** Generic numeric input (row 105) with optional bounds; value flows as number|null. */
@Component({
  selector: 'app-number-input',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => NumberInputComponent), multi: true }, { provide: NG_VALIDATORS, useExisting: forwardRef(() => NumberInputComponent), multi: true }],
  template: `
    @if (label) { <label [attr.for]="id || null">{{ label }}</label> }
    <input [id]="id || null" [name]="name || null" type="text" dir="ltr" inputmode="decimal" enterkeyhint="next"
      autocomplete="off" [value]="text()" [disabled]="disabled()" [required]="required"
      [attr.min]="min ?? null" [attr.max]="max ?? null" [attr.placeholder]="placeholder"
      [attr.aria-invalid]="showError ? true : null" [attr.aria-describedby]="describedBy || null"
      (input)="onInput($any($event.target).value)" (blur)="onTouched()" />
    @if (hint) { <small class="hint">{{ hint }}</small> }
    @if (showError && errorText) { <small class="field-error" role="alert">{{ errorText }}</small> }
  `,
  styles: [`
    :host { display: grid; gap: .35rem; }
    label { font-weight: 600; }
    input { min-height: var(--app-space-12); padding: 0 var(--app-space-3); text-align: left; font-variant-numeric: tabular-nums; }
    .hint { color: var(--app-text-muted); }
    .field-error { color: var(--app-danger-text); font-weight: 600; }
  `],
})
export class NumberInputComponent implements ControlValueAccessor, Validator {
  @Input() id = '';
  @Input() name = '';
  @Input() label = '';
  @Input() hint = '';
  @Input() errorText = '';
  @Input() describedBy = '';
  @Input() placeholder = '';
  @Input() required = false;
  @Input() showError = false;
  @Input() min: number | null = null;
  @Input() max: number | null = null;
  @Input() integerOnly = true;

  readonly text = signal('');
  readonly disabled = signal(false);
  private onChange: (value: number | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  onInput(raw: string): void {
    const cleaned = toEnglishDigits(raw).replace(this.integerOnly ? /[^\d]/g : /[^\d.]/g, '');
    this.text.set(cleaned);
    const next = cleaned ? Number(cleaned) : null;
    this.onChange(next !== null && Number.isFinite(next) ? next : null);
  }
  onBlur(): void { this.onTouched(); }

  writeValue(value: number | string | null): void {
    this.text.set(value === null || value === '' ? '' : String(value));
  }
  registerOnChange(fn: (value: number | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void { this.disabled.set(disabled); }

  validate(control: AbstractControl<number | string | null>): ValidationErrors | null {
    const value = control.value;
    if (this.required && (value === null || value === '')) return { required: true };
    if (typeof value === 'number') {
      if (this.min !== null && value < this.min) return { min: { min: this.min, actual: value } };
      if (this.max !== null && value > this.max) return { max: { max: this.max, actual: value } };
    }
    return null;
  }
  registerOnValidatorChange(fn: () => void): void { this.onValidatorChange = fn; }
  private onValidatorChange: () => void = () => undefined;
}
