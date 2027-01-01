import { ChangeDetectionStrategy, ChangeDetectorRef, Component, forwardRef, Input, inject } from '@angular/core';
import { ControlValueAccessor, FormsModule, NG_VALUE_ACCESSOR } from '@angular/forms';

/** Free-form tag editor. Enter/comma commits, Backspace removes the last tag. */
@Component({
  selector: 'app-tag-input',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './tag-input.component.html',
  styleUrl: './tag-input.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => TagInputComponent),
    multi: true,
  }],
})
export class TagInputComponent implements ControlValueAccessor {
  @Input() inputId = 'appTagInput';
  @Input() label = '';
  @Input() placeholder = 'افزودن برچسب…';
  @Input() maxTags = 20;
  @Input() maxLength = 64;
  @Input() allowDuplicates = false;

  tags: string[] = [];
  draft = '';
  disabled = false;
  error = '';

  private readonly changeDetector = inject(ChangeDetectorRef);
  private onChange: (value: string[]) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: string[] | null): void {
    this.tags = Array.isArray(value) ? this.normalizeList(value) : [];
    this.changeDetector.markForCheck();
  }
  registerOnChange(fn: (value: string[]) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void { this.disabled = disabled; this.changeDetector.markForCheck(); }

  commit(): void {
    if (this.disabled) return;
    const value = this.normalize(this.draft);
    if (!value) { this.draft = ''; this.error = ''; return; }
    if (value.length > this.maxLength) {
      this.error = `هر برچسب حداکثر ${this.maxLength} نویسه می‌تواند داشته باشد.`;
      return;
    }
    const duplicate = this.tags.some(tag => tag.toLocaleLowerCase() === value.toLocaleLowerCase());
    if (!this.allowDuplicates && duplicate) {
      this.error = 'این برچسب قبلاً اضافه شده است.';
      this.draft = '';
      return;
    }
    if (this.tags.length >= this.maxTags) {
      this.error = `حداکثر ${this.maxTags} برچسب می‌توانید اضافه کنید.`;
      return;
    }
    this.tags = [...this.tags, value];
    this.draft = '';
    this.error = '';
    this.onChange([...this.tags]);
    this.onTouched();
  }
  remove(index: number): void {
    if (this.disabled || !Number.isSafeInteger(index) || index < 0 || index >= this.tags.length) return;
    this.tags = this.tags.filter((_, current) => current !== index);
    this.error = '';
    this.onChange([...this.tags]);
    this.onTouched();
  }
  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      this.commit();
    } else if (event.key === 'Backspace' && !this.draft && this.tags.length) {
      this.remove(this.tags.length - 1);
    }
  }
  onPaste(event: ClipboardEvent): void {
    const text = event.clipboardData?.getData('text') ?? '';
    if (!/[\n,;،]/.test(text)) return;
    event.preventDefault();
    for (const part of text.split(/[\n,;،]+/)) {
      this.draft = part;
      this.commit();
    }
  }
  markTouched(): void { this.onTouched(); }
  private normalize(value: string): string { return value.trim().replace(/\s+/g, ' '); }
  private normalizeList(values: unknown[]): string[] {
    const normalized = values.filter((value): value is string => typeof value === 'string')
      .map(value => this.normalize(value)).filter(Boolean);
    return this.allowDuplicates ? normalized.slice(0, this.maxTags)
      : [...new Map(normalized.map(value => [value.toLocaleLowerCase(), value])).values()].slice(0, this.maxTags);
  }
}
