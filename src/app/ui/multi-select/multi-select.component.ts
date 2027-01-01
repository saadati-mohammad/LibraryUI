import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, forwardRef, Input, inject } from '@angular/core';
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
  private readonly host = inject(ElementRef<HTMLElement>);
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
    if (event.key === 'Escape') {
      this.open = false;
      this.query = '';
      this.onTouched();
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!this.open) { this.open = true; return; }
      const option = this.visibleOptions.find(item => !item.disabled
        && (event.key === 'ArrowDown' ? !this.selected.includes(item.value) : this.selected.includes(item.value)));
      if (option) this.host.nativeElement.querySelector<HTMLElement>(`[data-option-value="${CSS.escape(option.value)}"]`)?.focus();
      return;
    }
    if (event.key === 'Enter' && this.open) {
      const focused = this.host.nativeElement.ownerDocument.activeElement as HTMLElement | null;
      const value = focused?.getAttribute('data-option-value');
      const option = value ? this.visibleOptions.find(item => item.value === value) : null;
      const first = option ?? this.visibleOptions.find(item => !item.disabled && !this.selected.includes(item.value));
      if (first && !first.disabled) { event.preventDefault(); this.choose(first); }
    }
  }
  onOptionKeydown(event: KeyboardEvent, option: MultiSelectOption): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const available = this.visibleOptions.filter(item => !item.disabled);
      const index = available.findIndex(item => item.value === option.value);
      const next = available[index + (event.key === 'ArrowDown' ? 1 : -1)];
      if (next) this.host.nativeElement.querySelector<HTMLElement>(`[data-option-value="${CSS.escape(next.value)}"]`)?.focus();
    } else if (event.key === 'Escape') {
      this.open = false;
      this.onTouched();
    }
  }
  onFocusout(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (next && this.host.nativeElement.contains(next)) return;
    this.open = false;
    this.onTouched();
  }
  markTouched(): void { this.onTouched(); }
}
