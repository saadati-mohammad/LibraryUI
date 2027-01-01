import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ButtonComponent } from '../../../ui/button/button.component';

/** Honest empty result state, distinct from loading and request failure. */
@Component({
  selector: 'app-empty-state',
  standalone: true,
  imports: [ButtonComponent],
  templateUrl: './empty-state.component.html',
  styleUrl: './empty-state.component.css',
})
export class EmptyStateComponent {
  @Input({ required: true }) title = '';
  @Input() message = '';
  @Input() symbol = '⌕';
  @Input() actionLabel = '';
  @Input() actionDisabled = false;
  @Input() compact = false;

  @Output() readonly actionRequested = new EventEmitter<void>();
}
