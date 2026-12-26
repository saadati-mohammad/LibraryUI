import { ChangeDetectionStrategy, Component, ElementRef, Injector, OnDestroy, forwardRef, inject, input, output, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR, NgControl } from '@angular/forms';
import { Observable, Subscription, catchError, of } from 'rxjs';
import { normalizeFaInput } from '../../core/util/persian-text.util';

/**
 * Row 106: RTL combobox with async suggestions.
 * - Typed text stays the form value (free entry always works).
 * - Suggestions come from the owner's `loadSuggestions` loader (debounced);
 *   keyboard: ↑/↓ move, Enter selects, Esc closes; mouse hover highlights;
 *   pointer selection happens on `pointerdown` so it beats the blur.
 * - With `allowCreate`, a «ساخت جدید» row appears when the typed text is not
 *   already among the suggestions; choosing it sets the value and emits
 *   `createRequested` so the owner can persist the new entry.
 * ARIA: `role="combobox"` on the input with `aria-activedescendant` pointing
 * at the highlighted option in the `listbox`.
 */
@Component({
  selector: 'app-autocomplete',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => AutocompleteComponent), multi: true }],
  template: `
    <div class="autocomplete" dir="rtl" (focusout)="onFocusout($event)">
      <input
        #textInput
        type="text"
        class="autocomplete-input"
        [id]="inputId()"
        [value]="text()"
        [placeholder]="placeholder()"
        [required]="required()"
        [disabled]="!interactive()"
        role="combobox"
        aria-autocomplete="list"
        [attr.aria-expanded]="isOpen()"
        [attr.aria-controls]="inputId() + '-listbox'"
        [attr.aria-activedescendant]="activeDescendant()"
        [attr.aria-invalid]="controlInvalid() ? 'true' : null"
        [attr.aria-describedby]="describedBy()"
        autocomplete="off"
        (input)="onInput($event)"
        (focus)="onFocus()"
        (keydown)="onKeydown($event)"
      />
      @if (isOpen() && interactive()) {
        <ul class="autocomplete-list" role="listbox" [id]="inputId() + '-listbox'">
          @if (loading()) {
            <li class="autocomplete-state" role="status">در حال جست‌وجو…</li>
          } @else {
            @for (option of options(); track option; let i = $index) {
              <li>
                <button
                  type="button"
                  role="option"
                  [id]="optionId(i)"
                  [attr.aria-selected]="highlighted() === i"
                  class="autocomplete-option"
                  [class.active]="highlighted() === i"
                  (pointerdown)="selectOption(option)"
                  (mouseenter)="highlighted.set(i)"
                >{{ option }}</button>
              </li>
            }
            @if (showCreateRow()) {
              <li>
                <button
                  type="button"
                  role="option"
                  [id]="optionId(options().length)"
                  [attr.aria-selected]="highlighted() === options().length"
                  class="autocomplete-option autocomplete-create"
                  [class.active]="highlighted() === options().length"
                  (pointerdown)="selectCreate()"
                  (mouseenter)="highlighted.set(options().length)"
                >ساخت جدید: «{{ text().trim() }}»</button>
              </li>
            }
            @if (!options().length && !showCreateRow()) {
              <li class="autocomplete-state">یافت نشد</li>
            }
          }
        </ul>
      }
    </div>
  `,
  styles: [`
    .autocomplete { position: relative; }
    .autocomplete-input { width: 100%; min-height: 2.75rem; padding-inline: .7rem; font: inherit; color: inherit; background: transparent; border: 1px solid var(--app-light-border-color-stronger); border-radius: var(--app-border-radius-small); box-sizing: border-box; }
    .autocomplete-input:focus-visible { outline: 2px solid var(--app-light-accent-primary); outline-offset: 1px; }
    .autocomplete-list { position: absolute; inset-inline: 0; top: calc(100% + .3rem); z-index: 60; margin: 0; padding: .3rem; list-style: none; max-height: 16rem; overflow: auto; background: var(--app-surface); border: 1px solid var(--app-light-border-color-stronger); border-radius: var(--app-border-radius-small); box-shadow: var(--app-shadow-3, 0 10px 24px rgb(0 0 0 / .18)); }
    .autocomplete-option { display: block; width: 100%; min-height: 44px; padding: .45rem .6rem; border: 0; border-radius: .4rem; background: transparent; color: inherit; font: inherit; text-align: start; cursor: pointer; }
    .autocomplete-option.active { background: var(--app-light-bg-tertiary); }
    .autocomplete-create { font-weight: 700; }
    .autocomplete-state { padding: .6rem; color: var(--app-light-text-secondary); font-size: .9rem; }
    [data-theme="dark"] .autocomplete-input { border-color: var(--app-dark-border-color-stronger); }
    [data-theme="dark"] .autocomplete-list { background: var(--app-dark-bg-secondary); border-color: var(--app-dark-border-color-stronger); }
    [data-theme="dark"] .autocomplete-option.active { background: var(--app-dark-bg-tertiary); }
    [data-theme="dark"] .autocomplete-state { color: var(--app-dark-text-secondary); }
  `],
})
export class AutocompleteComponent implements ControlValueAccessor, OnDestroy {
  /** id of the inner text input (label `for` targets and e2e locators keep working). */
  readonly inputId = input('appAutocomplete');
  readonly placeholder = input('');
  /** `aria-describedby` target rendered by the owner (error/hint paragraph id). */
  readonly describedBy = input<string | null>(null);
  readonly required = input(false);
  readonly disabled = input(false);
  /** Async suggestion loader; receives the normalized query. */
  readonly loadSuggestions = input<((query: string) => Observable<string[]>) | null>(null);
  /** Show a «ساخت جدید» row when the typed text is not among the suggestions. */
  readonly allowCreate = input(false);
  /** Debounce in ms applied to typed searches. */
  readonly debounceMs = input(250);

  /** Emits when the user picks the «ساخت جدید» row (owner persists the entry). */
  readonly createRequested = output<string>();

  protected readonly text = signal('');
  protected readonly options = signal<string[]>([]);
  protected readonly loading = signal(false);
  protected readonly highlighted = signal(-1);
  protected readonly isOpen = signal(false);
  protected readonly isDisabled = signal(false);

  private readonly host = inject(ElementRef<HTMLElement>);
  // The host NgControl is resolved lazily through the Injector: injecting it
  // eagerly here would cycle (FormControlDirective -> NG_VALUE_ACCESSOR -> this).
  private readonly injector = inject(Injector);
  private ngControlInstance: NgControl | null = null;
  private ngControlResolved = false;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private searchSub: Subscription | null = null;
  private lastSearchedFor = '\u0001never';

  private onChange: (value: string | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  // --- ControlValueAccessor -------------------------------------------------

  writeValue(value: string | null): void {
    this.text.set(value ?? '');
  }

  registerOnChange(fn: (value: string | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void { this.isDisabled.set(disabled); }

  protected interactive(): boolean { return !this.disabled() && !this.isDisabled(); }

  protected controlInvalid(): boolean {
    if (!this.ngControlResolved) {
      this.ngControlResolved = true;
      try {
        this.ngControlInstance = this.injector.get(NgControl, null, { optional: true, self: true });
      } catch {
        this.ngControlInstance = null;
      }
    }
    const control = this.ngControlInstance;
    return !!(control && control.invalid && control.touched);
  }

  protected activeDescendant(): string | null {
    const index = this.highlighted();
    return index >= 0 && this.isOpen() ? this.optionId(index) : null;
  }

  protected optionId(index: number): string {
    return `${this.inputId()}-option-${index}`;
  }

  protected showCreateRow(): boolean {
    if (!this.allowCreate()) return false;
    const typed = normalizeFaInput(this.text()).trim().toLowerCase();
    if (!typed) return false;
    return !this.options().some(option => normalizeFaInput(option).trim().toLowerCase() === typed);
  }

  protected onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.text.set(value);
    this.onChange(value);
    this.highlighted.set(-1);
    this.isOpen.set(true);
    this.scheduleSearch(value);
  }

  protected onFocus(): void {
    this.isOpen.set(true);
    // Populate on first focus so the list is ready before typing.
    if (this.lastSearchedFor !== this.text()) this.scheduleSearch(this.text(), 0);
  }

  protected onFocusout(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (next && this.host.nativeElement.contains(next)) return;
    this.isOpen.set(false);
    this.onTouched();
  }

  protected onKeydown(event: KeyboardEvent): void {
    const rowCount = this.options().length + (this.showCreateRow() ? 1 : 0);
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.isOpen.set(true);
        if (rowCount > 0) this.highlighted.set((this.highlighted() + 1) % rowCount);
        else this.scheduleSearch(this.text(), 0);
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (rowCount > 0) {
          this.highlighted.set(this.highlighted() <= 0 ? rowCount - 1 : this.highlighted() - 1);
        }
        break;
      case 'Enter': {
        const index = this.highlighted();
        if (this.isOpen() && index >= 0) {
          event.preventDefault();
          if (index < this.options().length) this.selectOption(this.options()[index]);
          else this.selectCreate();
        }
        break;
      }
      case 'Escape':
        this.isOpen.set(false);
        this.highlighted.set(-1);
        break;
      default:
        break;
    }
  }

  protected selectOption(option: string): void {
    this.text.set(option);
    this.onChange(option);
    this.lastSearchedFor = option;
    this.highlighted.set(-1);
    this.isOpen.set(false);
    this.onTouched();
  }

  protected selectCreate(): void {
    const name = this.text().trim();
    if (!name) return;
    this.onChange(name);
    this.createRequested.emit(name);
    this.lastSearchedFor = name;
    this.highlighted.set(-1);
    this.isOpen.set(false);
    this.onTouched();
  }

  ngOnDestroy(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchSub?.unsubscribe();
  }

  private scheduleSearch(query: string, delayMs?: number): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.runSearch(query), delayMs ?? this.debounceMs());
  }

  private runSearch(query: string): void {
    const loader = this.loadSuggestions();
    this.lastSearchedFor = query;
    if (!loader) {
      this.options.set([]);
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.searchSub?.unsubscribe();
    this.searchSub = loader(normalizeFaInput(query)).pipe(catchError(() => of<string[]>([]))).subscribe({
      next: suggestions => {
        this.options.set(suggestions);
        this.loading.set(false);
        this.highlighted.set(-1);
      },
      error: () => {
        this.options.set([]);
        this.loading.set(false);
      },
    });
  }
}
