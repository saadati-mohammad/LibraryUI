import { ChangeDetectionStrategy, Component, computed, forwardRef, Input, signal } from '@angular/core';
import { AbstractControl, ControlValueAccessor, NG_VALIDATORS, NG_VALUE_ACCESSOR, ValidationErrors, Validator } from '@angular/forms';
import { isbn10To13, isbn13To10, isValidIsbn, normalizeIsbn } from '../../core/util/isbn.util';

/**
 * ISBN input (row 105): strips separators/Persian digits and shows the converted
 * counterpart (ISBN-10 <-> ISBN-13) once the value is valid.
 */
@Component({
  selector: 'app-isbn-input',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => IsbnInputComponent), multi: true }, { provide: NG_VALIDATORS, useExisting: forwardRef(() => IsbnInputComponent), multi: true }],
  template: `
    @if (label) { <label [attr.for]="id || null">{{ label }}</label> }
    <input [id]="id || null" [name]="name || null" type="text" dir="ltr" inputmode="numeric" enterkeyhint="next"
      autocomplete="off" [value]="value()" [disabled]="disabled()" [required]="required"
      [attr.placeholder]="placeholder" [attr.aria-invalid]="showError ? true : null"
      [attr.aria-describedby]="describedBy || null"
      (input)="setValue($any($event.target).value)" (blur)="normalize(); onTouched()" />
    @if (counterpart(); as other) { <small class="hint">معادل: <bdi dir="ltr">{{ other }}</bdi></small> }
    @if (hint) { <small class="hint">{{ hint }}</small> }
    @if (showError && errorText) { <small class="field-error" role="alert">{{ errorText }}</small> }
  `,
  styles: [`
    :host { display: grid; gap: .35rem; }
    label { font-weight: 600; }
    input { min-height: var(--app-space-12); padding: 0 var(--app-space-3); text-align: left; }
    .hint { color: var(--app-text-muted); }
    .field-error { color: var(--app-danger-text); font-weight: 600; }
  `],
})
export class IsbnInputComponent implements ControlValueAccessor, Validator {
  @Input() id = '';
  @Input() name = '';
  @Input() label = '';
  @Input() hint = '';
  @Input() errorText = '';
  @Input() describedBy = '';
  @Input() placeholder = 'ISBN';
  @Input() required = false;
  @Input() showError = false;

  readonly value = signal('');
  readonly disabled = signal(false);
  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  /** Converted counterpart shown only for a checksum-valid value. */
  readonly counterpart = computed(() => {
    const normalized = normalizeIsbn(this.value());
    if (!isValidIsbn(normalized)) return '';
    return normalized.length === 13 ? isbn13To10(normalized) ?? '' : isbn10To13(normalized) ?? '';
  });

  setValue(next: string): void { this.value.set(next); this.onChange(next); }
  normalize(): void {
    const normalized = normalizeIsbn(this.value());
    if (normalized !== this.value()) this.setValue(normalized);
  }
  onBlur(): void { this.onTouched(); }

  writeValue(value: string | null): void { this.value.set(value ?? ''); }
  registerOnChange(fn: (value: string) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void { this.disabled.set(disabled); }

  validate(control: AbstractControl<string | null>): ValidationErrors | null {
    const raw = control.value ?? '';
    if (this.required && !raw) return { required: true };
    if (raw && !isValidIsbn(normalizeIsbn(raw))) return { isbn: true };
    return null;
  }
  registerOnValidatorChange(fn: () => void): void { this.onValidatorChange = fn; }
  private onValidatorChange: () => void = () => undefined;
}
