import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/**
 * Labeled field shell (row 105): label + required mark, projected control, hint and
 * error slot wiring. The hint/error element ids follow `{id}-hint` / `{id}-error`
 * so consumers can reference them from `aria-describedby` on the inner control.
 */
@Component({
  selector: 'app-field-wrapper',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="field">
      @if (label) {
        <label [attr.for]="id || null">{{ label }}@if (required) { <span class="required" aria-hidden="true">*</span> }</label>
      }
      <ng-content />
      @if (hint) { <small [id]="id ? id + '-hint' : null" class="hint">{{ hint }}</small> }
      @if (error) { <small [id]="id ? id + '-error' : null" class="field-error" role="alert">{{ error }}</small> }
      @if (showCounter && maxLength) {
        <small class="counter" aria-hidden="true">{{ length }} / {{ maxLength }}</small>
      }
    </div>
  `,
  styles: [`
    .field { display: grid; gap: .35rem; }
    label { font-weight: 600; }
    .required { color: var(--app-danger-text); margin-inline-start: .2rem; }
    .hint { color: var(--app-text-muted); }
    .field-error { color: var(--app-danger-text); font-weight: 600; }
    .counter { color: var(--app-text-muted); justify-self: end; font-variant-numeric: tabular-nums; }
  `],
})
export class FieldWrapperComponent {
  @Input() label = '';
  @Input() id = '';
  @Input() required = false;
  @Input() hint = '';
  @Input() error = '';
  @Input() maxLength = 0;
  @Input() length = 0;
  @Input() showCounter = false;
}
