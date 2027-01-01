import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

/** Consistent, accessible native select wrapper. Options are projected by the owner. */
@Component({
  selector: 'app-select',
  standalone: true,
  templateUrl: './select.component.html',
  styleUrl: './select.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectComponent {
  @Input({ required: true }) selectId = '';
  @Input() value = '';
  @Input() ariaLabel = '';
  @Input() describedBy = '';
  @Input() disabled = false;
  @Input() required = false;
  @Input() invalid = false;
  @Input() placeholder = '';

  @Output() readonly valueChange = new EventEmitter<string>();

  onChange(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLSelectElement) this.valueChange.emit(target.value);
  }
}
