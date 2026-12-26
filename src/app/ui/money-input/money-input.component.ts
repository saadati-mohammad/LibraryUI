import { ChangeDetectionStrategy, Component, forwardRef, Input, signal } from '@angular/core';
import { AbstractControl, ControlValueAccessor, NG_VALIDATORS, NG_VALUE_ACCESSOR, ValidationErrors, Validator } from '@angular/forms';
import { formatFaNumber, toEnglishDigits } from '../../core/util/persian-text.util';

/**
 * Integer money input (row 105): digits-only entry (Persian digits accepted),
 * grouped Persian formatting on blur, numeric value through the form control.
 * Amounts are integer rials on the wire; `currencyLabel` only describes the unit.
 */
@Component({
  selector: 'app-money-input',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => MoneyInputComponent), multi: true }, { provide: NG_VALIDATORS, useExisting: forwardRef(() => MoneyInputComponent), multi: true }],
  template: `
    @if (label) { <label [attr.for]="id || null">{{ label }}</label> }
    <span class="money-row">
      <input [id]="id || null" [name]="name || null" type="text" dir="ltr" inputmode="numeric" enterkeyhint="done"
        autocomplete="off" [value]="display()" [disabled]="disabled()" [required]="required"
        [attr.placeholder]="placeholder" [attr.aria-invalid]="showError ? true : null"
        [attr.aria-describedby]="describedBy || null"
        (input)="onInput($any($event.target).value)" (blur)="format(); onTouched()" />
      @if (currencyLabel) { <span class="unit" aria-hidden="true">{{ currencyLabel }}</span> }
    </span>
    @if (hint) { <small class="hint">{{ hint }}</small> }
    @if (showError && errorText) { <small class="field-error" role="alert">{{ errorText }}</small> }
  `,
  styles: [`
    :host { display: grid; gap: .35rem; }
    label { font-weight: 600; }
    .money-row { display: flex; align-items: center; gap: var(--app-space-2); }
    input { flex: 1; min-width: 0; min-height: var(--app-space-12); padding: 0 var(--app-space-3); text-align: left; font-variant-numeric: tabular-nums; }
    .unit { color: var(--app-text-muted); }
    .hint { color: var(--app-text-muted); }
    .field-error { color: var(--app-danger-text); font-weight: 600; }
  `],
})
export class MoneyInputComponent implements ControlValueAccessor, Validator {
  @Input() id = '';
  @Input() name = '';
  @Input() label = '';
  @Input() hint = '';
  @Input() errorText = '';
  @Input() describedBy = '';
  @Input() placeholder = '0';
  @Input() required = false;
  @Input() showError = false;
  @Input() currencyLabel = 'ریال';

  readonly amount = signal<number | null>(null);
  readonly display = signal('');
  readonly disabled = signal(false);
  private onChange: (value: number | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  onInput(raw: string): void {
    const digits = toEnglishDigits(raw).replace(/[^\d]/g, '');
    this.display.set(digits);
    const next = digits ? Number.parseInt(digits, 10) : null;
    this.amount.set(next);
    this.onChange(next);
  }
  format(): void {
    const current = this.amount();
    this.display.set(current === null ? '' : formatFaNumber(current, { latinDigits: true }));
  }
  onBlur(): void { this.onTouched(); }

  writeValue(value: number | string | null): void {
    const next = value === null || value === '' ? null : Number(value);
    const safe = next !== null && Number.isFinite(next) ? next : null;
    this.amount.set(safe);
    this.display.set(safe === null ? '' : formatFaNumber(safe, { latinDigits: true }));
  }
  registerOnChange(fn: (value: number | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void { this.disabled.set(disabled); }

  validate(control: AbstractControl<number | string | null>): ValidationErrors | null {
    if (this.required && (control.value === null || control.value === '')) return { required: true };
    return null;
  }
  registerOnValidatorChange(fn: () => void): void { this.onValidatorChange = fn; }
  private onValidatorChange: () => void = () => undefined;
}
