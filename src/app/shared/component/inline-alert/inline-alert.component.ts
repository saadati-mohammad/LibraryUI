import { Component, EventEmitter, Input, Output } from '@angular/core';

export type InlineAlertKind = 'info' | 'success' | 'warning' | 'error';

/**
 * Reusable page-level feedback for recoverable failures and important status.
 * Toasts remain useful for brief confirmations; this component keeps actionable
 * information visible in the page until the user dismisses it or the issue clears.
 */
@Component({
  selector: 'app-inline-alert',
  standalone: true,
  templateUrl: './inline-alert.component.html',
  styleUrl: './inline-alert.component.css',
})
export class InlineAlertComponent {
  @Input() kind: InlineAlertKind = 'info';
  @Input() title = '';
  @Input({ required: true }) message = '';
  @Input() actionLabel = '';
  @Input() dismissible = false;

  @Output() readonly actionRequested = new EventEmitter<void>();
  @Output() readonly dismissed = new EventEmitter<void>();

  get symbol(): string {
    switch (this.kind) {
      case 'success': return '✓';
      case 'warning': return '!';
      case 'error': return '×';
      default: return 'i';
    }
  }

  get actionLabelId(): string | null {
    return this.actionLabel ? 'inline-alert-action' : null;
  }
}
