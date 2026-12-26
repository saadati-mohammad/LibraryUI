import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Observable, of } from 'rxjs';
import { AutocompleteComponent } from './autocomplete.component';

const NAMES = ['علی کاظمی', 'محمد کاظمی', 'رضا احمدی', 'سارا محمدی'];

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [ReactiveFormsModule, AutocompleteComponent],
  template: `<app-autocomplete inputId="authorField" [formControl]="control" [loadSuggestions]="loader" [allowCreate]="true" (createRequested)="created.set($event)"/>`,
})
class Host {
  readonly control = new FormControl<string | null>(null);
  readonly created = signal<string | null>(null);
  readonly loader = (query: string): Observable<string[]> =>
    of(NAMES.filter(name => !query || name.includes(query)));
}

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

describe('AutocompleteComponent (row 106)', () => {
  let fixture: ComponentFixture<Host>;
  let hostEl: HTMLElement;
  let input: HTMLInputElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Host] });
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    hostEl = fixture.nativeElement as HTMLElement;
    input = hostEl.querySelector('input')!;
  });

  afterEach(() => fixture.destroy());

  async function typeAndSettle(value: string): Promise<void> {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await sleep(320);
    fixture.detectChanges();
  }

  it('marks the input as an ARIA combobox with the requested id', () => {
    expect(input.id).toBe('authorField');
    expect(input.getAttribute('role')).toBe('combobox');
    expect(input.getAttribute('aria-autocomplete')).toBe('list');
    expect(input.getAttribute('aria-controls')).toBe('authorField-listbox');
  });

  it('shows debounced suggestions and selects one with arrow keys + Enter', async () => {
    await typeAndSettle('کاظمی');
    const options = hostEl.querySelectorAll('.autocomplete-option');
    // Two matches plus the «ساخت جدید» row (typed text is not itself a suggestion).
    expect(options.length).toBe(3);
    expect(fixture.componentInstance.control.value).toBe('کاظمی');

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();
    expect(input.getAttribute('aria-activedescendant')).toBe('authorField-option-0');

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.control.value).toBe('علی کاظمی');
    expect(hostEl.querySelector('.autocomplete-list')).toBeNull();
  });

  it('offers «ساخت جدید» when the typed text is not a suggestion and emits it', async () => {
    await typeAndSettle('نویسنده تازه');
    const rows = [...hostEl.querySelectorAll('.autocomplete-option')];
    const createRow = rows.find(row => row.textContent?.includes('ساخت جدید'));
    expect(createRow).not.toBeUndefined();
    (createRow as HTMLButtonElement).dispatchEvent(new Event('pointerdown', { bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.created()).toBe('نویسنده تازه');
    expect(fixture.componentInstance.control.value).toBe('نویسنده تازه');
  });

  it('does not offer create when the typed text already matches a suggestion', async () => {
    await typeAndSettle('علی کاظمی');
    const rows = [...hostEl.querySelectorAll('.autocomplete-option')];
    expect(rows.some(row => row.textContent?.includes('ساخت جدید'))).toBe(false);
  });

  it('closes on Escape and keeps the typed value', async () => {
    await typeAndSettle('احمدی');
    expect(hostEl.querySelector('.autocomplete-list')).not.toBeNull();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(hostEl.querySelector('.autocomplete-list')).toBeNull();
    expect(fixture.componentInstance.control.value).toBe('احمدی');
  });
});
