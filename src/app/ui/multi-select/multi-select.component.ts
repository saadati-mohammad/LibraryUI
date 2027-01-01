import { ChangeDetectionStrategy, ChangeDetectorRef, Component, forwardRef, Input, inject } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

export interface MultiSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

/** Accessible multi-select with removable chips and an owner-supplied option list. */
@Component({
  selector: 'app-multi-select',
  standalone: true,
  templateUrl: './multi-select.component.html',
  styleUrl: './multi-select.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => MultiSelectComponent),
    multi: true,
  }],
})
export class MultiSelectComponent implements ControlValueAccessor {
  @Input() inputId = 'appMultiSelect';
  @Input() label = '';
  @Input() placeholder = 'جست‌وجو یا انتخاب…';
  @Input() options: MultiSelectOption[] = [];
  @Input() maxSelected = 0;
  @Input() emptyLabel = 'گزینه‌ای یافت نشد.';

  selected: string[] = [];
  query = '';
  open = false;
  disabled = false;

  private readonly changeDetector = inject(ChangeDetectorRef);
  private onChange: (value: string[]) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  get visibleOptions(): MultiSelectOption[] {
    const query = this.query.trim().toLocaleLowerCase();
    return this.options.filter(option => !query || option.label.toLocaleLowerCase().includes(query));
  }

  get selectedOptions(): MultiSelectOption[] {
    return this.selected.map(value => this.options.find(option => option.value === value)
      ?? { value, label: value });
  }

  get canSelectMore(): boolean {
    return !this.maxSelected || this.selected.length < this.maxSelected;
  }

  writeValue(value: string[] | null): void {
    this.selected = Array.isArray(value) ? [...new Set(value.filter(item => typeof item === 'string'))] : [];
    this.changeDetector.markForCheck();
  }
  registerOnChange(fn: (value: string[]) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void { this.disabled = disabled; this.changeDetector.markForCheck(); }

  toggle(): void {
    if (this.disabled) return;
    this.open = !this.open;
    if (this.open) this.query = '';
    this.onTouched();
  }
  choose(option: MultiSelectOption): void {
    if (this.disabled || option.disabled) return;
    this.selected = this.selected.includes(option.value)
      ? this.selected.filter(value => value !== option.value)
      : this.canSelectMore ? [...this.selected, option.value] : this.selected;
    this.onChange([...this.selected]);
  }
  remove(value: string): void {
    if (this.disabled) return;
    this.selected = this.selected.filter(item => item !== value);
    this.onChange([...this.selected]);
  }
  onQuery(value: string): void { this.query = value; }
  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') { this.open = false; this.onTouched(); }
    if (event.key === 'Enter' && this.open) {
      const first = this.visibleOptions.find(option => !option.disabled && !this.selected.includes(option.value));
      if (first) { event.preventDefault(); this.choose(first); }
    }
  }
  markTouched(): void { this.onTouched(); }
}
