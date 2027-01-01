import { ChangeDetectionStrategy, Component, ElementRef, forwardRef, HostListener, input, signal, viewChild, effect, untracked } from '@angular/core';
import { A11yModule } from '@angular/cdk/a11y';
import { ControlValueAccessor, NG_VALIDATORS, NG_VALUE_ACCESSOR, ValidationErrors, Validator } from '@angular/forms';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ConnectedPosition, OverlayModule } from '@angular/cdk/overlay';
import { isValidJalaaliDate, jalaaliMonthLength, toGregorian, toJalaali, toGregorian as jalaliToGregorian } from 'jalaali-js';
import { FaIconComponent } from '../../../ui/icon/icon.component';
import { SelectComponent } from '../../../ui/select/select.component';

/**
 * Row 107: one date component for the whole app.
 * - `mode="range"`: two-click range selection; the form value is `{ from, to }`
 *   (Gregorian ISO dates), emitted only once both ends are picked.
 * - `showTime` (single mode): hour/minute selects in the picker footer; the
 *   value becomes `YYYY-MM-DDTHH:mm`.
 * - Month/year jump selects in the picker header; Saturday is the first
 *   weekday column; Friday holidays can be marked (`disableFridays`) and
 *   explicit `holidays` (ISO dates) are marked — and blocked from selection
 *   and typing validation when `disableHolidays` is set.
 * - Typed input is masked to `YYYY/MM/DD` (Persian or Latin digits) while
 *   still accepting free typing so validation messages stay meaningful.
 * - Arrow keys move between days, PageUp/PageDown change month, and the
 *   footer has an «امروز» shortcut. Today is marked with `aria-current`.
 */
export interface DateRangeValue { from: string; to: string }
export type DateInputValue = string | DateRangeValue | null;

const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
const WEEKDAYS = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];
const latinDigits = (value: string): string => value.replace(/[۰-۹٠-٩]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit) >= 0 ? '۰۱۲۳۴۵۶۷۸۹'.indexOf(digit) : '٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
const pad = (value: number): string => String(value).padStart(2, '0');
const isoDate = (year: number, month: number, day: number): string => `${year}-${pad(month)}-${pad(day)}`;

/** The library uses Tehran's calendar day even when a staff device is in another timezone. */
const tehranGregorianDate = (now: Date = new Date()): { gy: number; gm: number; gd: number } => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: string): number => Number(parts.find(item => item.type === type)?.value);
  return { gy: part('year'), gm: part('month'), gd: part('day') };
};
const tehranJalaaliDate = (): { jy: number; jm: number; jd: number } => {
  const today = tehranGregorianDate();
  return toJalaali(today.gy, today.gm, today.gd);
};
const MASKABLE = /^[\d۰-۹٠-٩/.\-\s]*$/;

@Component({
  selector: 'app-date-input', standalone: true, imports: [A11yModule, FaIconComponent, MatTooltipModule, OverlayModule, SelectComponent],
  templateUrl: './date-input.component.html', styleUrl: './date-input.component.css', changeDetection: ChangeDetectionStrategy.Eager,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DateInputComponent), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => DateInputComponent), multi: true }],
})
export class DateInputComponent implements ControlValueAccessor, Validator {
  readonly inputId = input('appDateInput');
  readonly min = input<string | null>(null);
  readonly max = input<string | null>(null);
  readonly describedBy = input<string | null>(null);
  readonly required = input(false);
  readonly placeholder = input('تاریخ شمسی (۱۴۰۵/۰۷/۱۹)');
  readonly disabled = input(false);
  /** 'range' keeps the picker open for a second click and emits `{from,to}` (row 108-style range). */
  readonly mode = input<'single' | 'range'>('single');
  /** Single mode footer time selects; value gains a `THH:mm` suffix (row 107). */
  readonly showTime = input(false);
  /** ISO dates marked as holidays in the grid (row 107). */
  readonly holidays = input<string[]>([]);
  /** When true, holiday dates cannot be picked or typed as valid values. */
  readonly disableHolidays = input(false);
  /** Marks every Jalali Friday as a holiday (the library's closed day). */
  readonly disableFridays = input(false);
  protected readonly value = signal<string | null>(null);
  protected readonly endValue = signal<string | null>(null);
  protected readonly pickingEnd = signal(false);
  protected readonly hour = signal('00');
  protected readonly minute = signal('00');
  protected readonly text = signal('');
  protected readonly touched = signal(false);
  protected readonly isDisabled = signal(false);
  protected readonly open = signal(false);
  protected readonly view = signal(tehranJalaaliDate());
  protected readonly months = MONTHS;
  protected readonly weekdays = WEEKDAYS;
  protected readonly hourOptions = Array.from({ length: 24 }, (_, i) => pad(i));
  protected readonly minuteOptions = Array.from({ length: 60 }, (_, i) => pad(i));
  protected readonly pickerPositions: ConnectedPosition[] = [
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 6 },
    { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -6 },
  ];
  private readonly inputRef = viewChild<ElementRef<HTMLInputElement>>('dateInput');
  private onChange: (value: DateInputValue) => void = () => undefined;
  private onTouched: () => void = () => undefined;
  private onValidatorChange: () => void = () => undefined;
  constructor() {
    effect(() => {
      this.min(); this.max(); this.holidays(); this.disableHolidays(); this.disableFridays(); this.mode();
      untracked(() => this.onValidatorChange());
    });
  }
  registerOnValidatorChange(fn: () => void): void { this.onValidatorChange = fn; }
  validate(): ValidationErrors | null {
    const errors: ValidationErrors = {};
    const start = this.value();
    const end = this.endValue();
    if (this.mode() === 'range') {
      if (this.text().trim() && !(start && end)) {
        if (start && !end) errors['dateRangeIncomplete'] = true;
        else errors['jalaliDate'] = true;
      }
      if (start && end && start > end) errors['dateRangeOrder'] = true;
    } else if (this.text().trim() && !start) {
      errors['jalaliDate'] = true;
    }
    const dates = [start, end].filter((d): d is string => !!d);
    if (dates.some(d => (this.min() && d < this.min()!) || (this.max() && d > this.max()!))) errors['dateBounds'] = true;
    if (this.disableHolidays() && dates.some(d => this.isHoliday(d))) errors['holiday'] = true;
    if (this.disableFridays() && dates.some(d => this.isFriday(d))) errors['holiday'] = true;
    return Object.keys(errors).length ? errors : null;
  }
  protected invalid(): boolean { return this.validate() !== null; }
  protected errorMessage(): string {
    const errors = this.validate();
    if (!errors) return '';
    if (errors['dateRangeIncomplete']) return 'بازه را با انتخاب تاریخ پایان کامل کنید.';
    if (errors['dateRangeOrder']) return 'تاریخ پایان نباید قبل از تاریخ شروع باشد.';
    if (errors['holiday']) return 'این روز تعطیل است و قابل انتخاب نیست.';
    if (errors['dateBounds']) return 'تاریخ خارج از محدودهٔ مجاز است.';
    return 'تاریخ معتبر و در محدودهٔ مجاز وارد کنید.';
  }
  protected descriptionIds(): string | null {
    return [this.describedBy(), this.touched() && this.invalid() ? `${this.inputId()}-error` : null]
      .filter(Boolean).join(' ') || null;
  }

  writeValue(value: DateInputValue): void {
    if (value && typeof value === 'object') {
      this.value.set(value.from ? value.from.split('T')[0] : null);
      this.endValue.set(value.to ? value.to.split('T')[0] : null);
      this.pickingEnd.set(false);
      this.text.set([this.toPersianText(this.value()), this.toPersianText(this.endValue())].filter(Boolean).join(' تا '));
      this.focusView(this.value());
      return;
    }
    const raw = value ?? null;
    const [datePart, timePart] = (raw ?? '').split('T');
    if (timePart && /^\d{2}:\d{2}/.test(timePart)) {
      const [h, m] = timePart.split(':');
      this.hour.set(h);
      this.minute.set(m);
    }
    const iso = raw ? datePart : null;
    this.value.set(iso);
    this.endValue.set(null);
    this.pickingEnd.set(false);
    this.text.set(this.toPersianText(iso));
    this.focusView(iso);
  }
  private focusView(iso: string | null): void {
    if (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      const [y, m, d] = iso.split('-').map(Number);
      this.view.set(toJalaali(y, m, d));
    }
  }
  registerOnChange(fn: (value: DateInputValue) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void { this.isDisabled.set(disabled); }
  protected interactive(): boolean { return !this.disabled() && !this.isDisabled(); }
  protected monthTitle(): string { const { jy, jm } = this.view(); return `${MONTHS[jm - 1]} ${this.formatNumber(jy)}`; }
  protected viewMonth(): number { return this.view().jm; }
  protected viewYear(): number { return this.view().jy; }
  protected yearOptions(): number[] {
    const current = tehranJalaaliDate().jy;
    return Array.from({ length: 21 }, (_, i) => current - 10 + i);
  }
  protected formatNumber(value: number): string { return new Intl.NumberFormat('fa-IR', { useGrouping: false }).format(value); }
  protected isHoliday(iso: string): boolean { return this.holidays().includes(iso); }
  protected isFriday(iso: string): boolean {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).getDay() === 5;
  }
  private dayDisabled(iso: string): boolean {
    return (this.min() !== null && iso < this.min()!)
      || (this.max() !== null && iso > this.max()!)
      || (this.disableHolidays() && this.isHoliday(iso))
      || (this.disableFridays() && this.isFriday(iso));
  }
  protected days(): { day: number | null; iso: string | null; selected: boolean; disabled: boolean; holiday: boolean; isToday: boolean; inRange: boolean; rangeEdge: boolean }[] {
    const { jy, jm } = this.view();
    const start = toGregorian(jy, jm, 1);
    const offset = (new Date(start.gy, start.gm - 1, start.gd).getDay() + 1) % 7;
    const length = jalaaliMonthLength(jy, jm);
    const count = Math.ceil((offset + length) / 7) * 7;
    const today = tehranGregorianDate();
    const todayIso = isoDate(today.gy, today.gm, today.gd);
    const range = this.mode() === 'range';
    const from = this.value();
    const to = this.endValue();
    return Array.from({ length: count }, (_, index) => {
      const day = index - offset + 1;
      if (day < 1 || day > length) return { day: null, iso: null, selected: false, disabled: true, holiday: false, isToday: false, inRange: false, rangeEdge: false };
      const g = jalaliToGregorian(jy, jm, day);
      const iso = isoDate(g.gy, g.gm, g.gd);
      const holiday = this.isHoliday(iso) || (this.disableFridays() && this.isFriday(iso));
      return {
        day, iso,
        selected: !range && this.value() === iso,
        disabled: this.dayDisabled(iso),
        holiday,
        isToday: iso === todayIso,
        inRange: range && !!from && !!to && iso >= from && iso <= to,
        rangeEdge: range && (iso === from || iso === to),
      };
    });
  }
  protected changeMonth(delta: number): void {
    if (!this.interactive()) return;
    let { jy, jm } = this.view();
    jm += delta;
    if (jm < 1) { jy--; jm = 12; }
    if (jm > 12) { jy++; jm = 1; }
    this.view.set({ jy, jm, jd: 1 });
  }
  protected onJumpMonth(value: string): void {
    const jm = Number(value);
    if (Number.isInteger(jm) && jm >= 1 && jm <= 12) this.view.set({ jy: this.view().jy, jm, jd: 1 });
  }
  protected onJumpYear(value: string): void {
    const jy = Number(value);
    if (Number.isInteger(jy) && jy > 0) this.view.set({ jy, jm: this.view().jm, jd: 1 });
  }
  protected selectDay(day: { iso: string | null; disabled: boolean }): void {
    if (!day.iso || day.disabled || !this.interactive()) return;
    if (this.mode() === 'range') {
      if (!this.pickingEnd() || !this.value()) {
        this.value.set(day.iso);
        this.endValue.set(null);
        this.pickingEnd.set(true);
        this.text.set(`${this.toPersianText(day.iso)} تا …`);
        this.emitRange();
        return;
      }
      let from = this.value()!;
      let to = day.iso;
      if (to < from) { const swap = from; from = to; to = swap; }
      this.value.set(from);
      this.endValue.set(to);
      this.pickingEnd.set(false);
      this.text.set(`${this.toPersianText(from)} تا ${this.toPersianText(to)}`);
      this.emitRange();
      this.finishPick();
      return;
    }
    this.value.set(day.iso);
    this.text.set(this.toPersianText(day.iso));
    this.emitSingle();
    if (!this.showTime()) this.finishPick();
  }
  private finishPick(): void {
    this.open.set(false);
    this.touched.set(true);
    this.onTouched();
    this.inputRef()?.nativeElement.focus();
  }
  protected confirmPicker(): void { this.finishPick(); }
  protected selectToday(): void {
    const today = tehranGregorianDate();
    const iso = isoDate(today.gy, today.gm, today.gd);
    this.view.set(toJalaali(today.gy, today.gm, today.gd));
    this.selectDay({ iso, disabled: this.dayDisabled(iso) });
  }
  protected selectionSummary(): string {
    const from = this.value();
    const to = this.endValue();
    if (!from) return 'بازه‌ای انتخاب نشده است.';
    if (this.pickingEnd()) return `شروع: ${this.toPersianText(from)} — تاریخ پایان را انتخاب کنید.`;
    return to ? `${this.toPersianText(from)} تا ${this.toPersianText(to)}` : this.toPersianText(from);
  }
  protected setHour(value: string): void {
    this.hour.set(value);
    if (this.mode() === 'single' && this.value()) this.emitSingle();
  }
  protected setMinute(value: string): void {
    this.minute.set(value);
    if (this.mode() === 'single' && this.value()) this.emitSingle();
  }
  private compose(dateIso: string): string {
    return this.showTime() && this.mode() === 'single' ? `${dateIso}T${this.hour()}:${this.minute()}` : dateIso;
  }
  private emitSingle(): void { this.onChange(this.value() ? this.compose(this.value()!) : null); }
  private emitRange(): void {
    const from = this.value();
    const to = this.endValue();
    this.onChange(from && to ? { from, to } : null);
  }
  private parseJalali(raw: string): string | null {
    const match = latinDigits(raw).trim().match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
    if (!match) return null;
    const [, ys, ms, ds] = match;
    const jy = Number(ys), jm = Number(ms), jd = Number(ds);
    if (!isValidJalaaliDate(jy, jm, jd)) return null;
    const g = toGregorian(jy, jm, jd);
    return isoDate(g.gy, g.gm, g.gd);
  }
  /** Mask reformatting keeps only digits and inserts the Jalali separators (row 107). */
  protected maskJalali(raw: string): string {
    const digits = latinDigits(raw).replace(/\D/g, '').slice(0, 8);
    if (!digits) return '';
    let latin = digits.slice(0, 4);
    if (digits.length > 4) latin += '/' + digits.slice(4, 6);
    if (digits.length > 6) latin += '/' + digits.slice(6, 8);
    return latin.replace(/\d/g, d => this.formatNumber(Number(d)));
  }
  protected onInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const raw = input.value;
    if (this.mode() === 'range') {
      const parts = raw.split(/\s+تا\s+|\s+-\s+/);
      const allMaskable = parts.every(p => MASKABLE.test(p));
      this.text.set(allMaskable ? parts.map(p => this.maskJalali(p)).join(' تا ') : raw);
      this.value.set(parts[0] ? this.parseJalali(parts[0]) : null);
      this.endValue.set(parts.length > 1 ? this.parseJalali(parts[1]) : null);
      if (this.value() && this.endValue()) this.pickingEnd.set(false);
      this.emitRange();
      return;
    }
    this.text.set(MASKABLE.test(raw) ? this.maskJalali(raw) : raw);
    this.value.set(this.parseJalali(raw));
    this.emitSingle();
  }
  protected onBlur(): void { this.touched.set(true); this.onTouched(); }
  protected togglePicker(): void {
    if (!this.interactive()) return;
    if (this.value()) {
      const [y, m, d] = this.value()!.split('-').map(Number);
      this.view.set(toJalaali(y, m, d));
    }
    this.open.update((value) => !value);
  }
  protected onGridKeydown(event: KeyboardEvent): void {
    const grid = event.currentTarget as HTMLElement;
    const buttons = [...grid.querySelectorAll<HTMLButtonElement>('.day:not(:disabled)')];
    if (!buttons.length) return;
    const activeIndex = buttons.indexOf(document.activeElement as HTMLButtonElement);
    let target: number | null = null;
    switch (event.key) {
      case 'ArrowLeft': target = activeIndex < 0 ? 0 : Math.min(buttons.length - 1, activeIndex + 1); break;
      case 'ArrowRight': target = activeIndex < 0 ? 0 : Math.max(0, activeIndex - 1); break;
      case 'ArrowDown': target = Math.min(buttons.length - 1, (activeIndex < 0 ? -1 : activeIndex) + 7); break;
      case 'ArrowUp': target = Math.max(0, (activeIndex < 0 ? 7 : activeIndex) - 7); break;
      case 'Home': target = 0; break;
      case 'End': target = buttons.length - 1; break;
      case 'PageDown': this.changeMonth(1); break;
      case 'PageUp': this.changeMonth(-1); break;
      default: return;
    }
    event.preventDefault();
    if (target !== null) buttons[target].focus();
  }
  protected toPersianText(value: string | null): string {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
    const [y, m, d] = value.split('-').map(Number);
    const jalali = toJalaali(y, m, d);
    return `${this.formatNumber(jalali.jy)}/${new Intl.NumberFormat('fa-IR', { minimumIntegerDigits: 2, useGrouping: false }).format(jalali.jm)}/${new Intl.NumberFormat('fa-IR', { minimumIntegerDigits: 2, useGrouping: false }).format(jalali.jd)}`;
  }
  @HostListener('document:keydown.escape') closeOnEscape(): void { this.open.set(false); }
}
