import { ChangeDetectionStrategy, ChangeDetectorRef, Component, forwardRef, Input, inject } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

export interface RadioOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

/** Native, keyboard-operable radio group with a typed ControlValueAccessor contract. */
@Component({
  selector: 'app-radio-group',
  standalone: true,
  templateUrl: './radio-group.component.html',
  styleUrl: './radio-group.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => RadioGroupComponent),
    multi: true,
  }],
})
export class RadioGroupComponent implements ControlValueAccessor {
  @Input() groupId = 'appRadioGroup';
  @Input() label = '';
  @Input() options: RadioOption[] = [];
  @Input() direction: 'row' | 'column' = 'column';
  @Input() required = false;

  value: string | null = null;
  disabled = false;

  private readonly changeDetector = inject(ChangeDetectorRef);
  private onChange: (value: string | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: string | null): void { this.value = value ?? null; this.changeDetector.markForCheck(); }
  registerOnChange(fn: (value: string | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void { this.disabled = disabled; this.changeDetector.markForCheck(); }

  select(value: string): void {
    if (this.disabled || !this.options.some(option => option.value === value && !option.disabled)) return;
    this.value = value;
    this.onChange(value);
    this.onTouched();
  }

  markTouched(): void { this.onTouched(); }
  optionId(index: number): string { return `${this.groupId}-option-${index}`; }
}
