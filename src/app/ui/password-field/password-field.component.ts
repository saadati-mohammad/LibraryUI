import { ChangeDetectionStrategy, Component, computed, forwardRef, Input, signal } from '@angular/core';
import { AbstractControl, ControlValueAccessor, NG_VALIDATORS, NG_VALUE_ACCESSOR, ValidationErrors, Validator } from '@angular/forms';

/**
 * Shared password field (row 105): visibility toggle with labelled stateful button,
 * strength meter and requirement checklist. Works with ngModel/reactive forms via
 * ControlValueAccessor; `showError` mirrors the host form's touched/submitted state.
 */
@Component({
  selector: 'app-password-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => PasswordFieldComponent), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => PasswordFieldComponent), multi: true },
  ],
  template: `
    @if (label) { <label [attr.for]="fieldId()">{{ label }}@if (required) { <span aria-hidden="true">*</span> }</label> }
    <span class="password-control">
      <input
        [id]="fieldId()" [name]="name || null" [type]="visible() ? 'text' : 'password'"
        [value]="value()" [disabled]="disabled()" [required]="required" [attr.minlength]="minLength || null"
        [attr.maxlength]="maxLength || null" [attr.autocomplete]="autocomplete"
        [attr.aria-invalid]="showError ? true : null"
        [attr.aria-describedby]="describedBy || null"
        (input)="setValue($any($event.target).value)" (blur)="onBlur()"
      />
      <button class="reveal" type="button" (click)="visible.update(v => !v)"
        [attr.aria-pressed]="visible()"
        [attr.aria-label]="visible() ? 'پنهان‌کردن گذرواژه' : 'نمایش گذرواژه'">{{ visible() ? 'پنهان' : 'نمایش' }}</button>
    </span>
    @if (hint) { <small class="hint">{{ hint }}</small> }
    @if (showError && errorText) { <small class="field-error" role="alert">{{ errorText }}</small> }
    @if (showStrength && value()) {
      <span class="strength">
        <progress [value]="strength()" max="4" [attr.aria-label]="'قدرت گذرواژه: ' + strength() + ' از ۴'"></progress>
        <span aria-hidden="true">{{ strengthLabel() }}</span>
      </span>
      <ul class="requirements">
        <li [class.met]="lengthOk()">○ حداقل {{ minLength }} نویسه</li>
        <li [class.met]="letterAndDigit()">○ ترکیب حرف و عدد</li>
        <li [class.met]="symbolOrCase()">○ نماد یا حروف بزرگ و کوچک</li>
      </ul>
    }
  `,
  styles: [`
    :host { display: grid; gap: .35rem; min-width: 0; grid-template-columns: minmax(0, 1fr); }
    label { font-weight: 600; }
    .password-control { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .password-control input { flex: 1; min-width: 0; min-height: var(--app-space-12); padding: 0 var(--app-space-3); }
    .reveal { min-height: var(--app-space-10); min-width: var(--app-space-12); padding: 0 var(--app-space-3); }
    .hint { color: var(--app-text-muted); }
    .field-error { color: var(--app-danger-text); font-weight: 600; }
    .strength { display: flex; align-items: center; gap: var(--app-space-2); color: var(--app-text-muted); font-size: var(--app-font-size-sm); }
    progress { width: 8rem; height: .5rem; accent-color: var(--app-brand-primary); }
    .requirements { margin: 0; padding-inline-start: 1.2rem; color: var(--app-text-muted); font-size: var(--app-font-size-sm); }
    .requirements li.met { color: var(--app-success-text); }
    .requirements li.met::marker { content: '✓ '; }
  `],
})
export class PasswordFieldComponent implements ControlValueAccessor, Validator {
  @Input() id = '';
  @Input() name = '';
  @Input() label = '';
  @Input() hint = '';
  @Input() errorText = '';
  @Input() describedBy = '';
  @Input() required = false;
  @Input() minLength = 12;
  @Input() maxLength = 128;
  @Input() autocomplete = 'new-password';
  @Input() showStrength = true;
  @Input() showError = false;

  /**
   * The authored `id` also lands on the host element, so the inner input gets
   * a suffixed id; otherwise the label's `for` resolves to the (non-labelable)
   * host and `label.control` is null.
   */
  fieldId(): string | null { return this.id ? `${this.id}-input` : null; }

  readonly value = signal('');
  readonly visible = signal(false);
  readonly disabled = signal(false);
  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  readonly lengthOk = computed(() => this.value().length >= this.minLength);
  readonly letterAndDigit = computed(() => /[\p{L}]/u.test(this.value()) && /\d/.test(this.value()));
  readonly symbolOrCase = computed(() => /[^\p{L}\p{N}\s]/u.test(this.value()) || (/[A-Z]/.test(this.value()) && /[a-z]/.test(this.value())));
  readonly strength = computed(() => {
    const checks = [this.lengthOk(), this.value().length >= 8, this.letterAndDigit(), this.symbolOrCase()];
    return checks.filter(Boolean).length;
  });
  readonly strengthLabel = computed(() => ['بسیار ضعیف', 'ضعیف', 'متوسط', 'خوب', 'قوی'][this.strength()] ?? 'ضعیف');

  setValue(next: string): void {
    this.value.set(next);
    this.onChange(next);
  }
  onBlur(): void { this.onTouched(); }

  writeValue(value: string | null): void { this.value.set(value ?? ''); }
  registerOnChange(fn: (value: string) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void { this.disabled.set(disabled); }

  validate(control: AbstractControl<string | null>): ValidationErrors | null {
    const value = control.value ?? '';
    if (this.required && !value) return { required: true };
    if (value && this.minLength && value.length < this.minLength) {
      return { minlength: { requiredLength: this.minLength, actualLength: value.length } };
    }
    return null;
  }
  registerOnValidatorChange(fn: () => void): void { this.onValidatorChange = fn; }
  private onValidatorChange: () => void = () => undefined;
}
