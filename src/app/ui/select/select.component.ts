import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, forwardRef, Input, Output, inject } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

/** Consistent, accessible native select wrapper and reactive/template forms adapter. */
@Component({
  selector: 'app-select',
  standalone: true,
  templateUrl: './select.component.html',
  styleUrl: './select.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => SelectComponent),
    multi: true,
  }],
})
export class SelectComponent implements ControlValueAccessor {
  @Input({ required: true }) selectId = '';
  @Input() value = '';
  @Input() ariaLabel = '';
  @Input() describedBy = '';
  @Input() disabled = false;
  @Input() required = false;
  @Input() invalid = false;
  @Input() placeholder = '';
  /** Use number for numeric reactive-form fields; blank maps to null. */
  @Input() valueType: 'string' | 'number' | 'nullable-string' | 'nullable-boolean' = 'string';

  @Output() readonly valueChange = new EventEmitter<string>();

  private readonly changeDetector = inject(ChangeDetectorRef);
  private onChange: (value: string | number | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: string | number | null | undefined): void {
    this.value = value === null || value === undefined ? '' : String(value);
    this.changeDetector.markForCheck();
  }
  registerOnChange(fn: (value: string | number | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void { this.disabled = disabled; this.changeDetector.markForCheck(); }

  onChangeValue(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) return;
    this.value = target.value;
    this.valueChange.emit(this.value);
    this.onChange(this.valueType === 'number'
      ? this.value === '' ? null : Number(this.value)
      : this.valueType === 'nullable-string'
        ? this.value === '' ? null : this.value
        : this.valueType === 'nullable-boolean'
          ? this.value === '' ? null : this.value === 'true'
          : this.value);
  }

  markTouched(): void { this.onTouched(); }
}
