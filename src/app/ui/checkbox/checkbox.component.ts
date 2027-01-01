import { ChangeDetectionStrategy, ChangeDetectorRef, Component, forwardRef, Input, inject } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

/** Accessible boolean form control; use appearance="switch" for a toggle presentation. */
@Component({
  selector: 'app-checkbox',
  standalone: true,
  templateUrl: './checkbox.component.html',
  styleUrl: './checkbox.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => CheckboxComponent),
    multi: true,
  }],
})
export class CheckboxComponent implements ControlValueAccessor {
  @Input() inputId = '';
  @Input() label = '';
  @Input() description = '';
  @Input() ariaLabel = '';
  @Input() appearance: 'checkbox' | 'switch' = 'checkbox';
  @Input() required = false;

  checked = false;
  disabled = false;

  private readonly changeDetector = inject(ChangeDetectorRef);

  private onChange: (value: boolean) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: boolean | null): void { this.checked = value === true; this.changeDetector.markForCheck(); }
  registerOnChange(fn: (value: boolean) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void { this.disabled = disabled; this.changeDetector.markForCheck(); }

  toggle(event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || this.disabled) return;
    this.checked = input.checked;
    this.onChange(this.checked);
    this.onTouched();
  }

  markTouched(): void { this.onTouched(); }
}
