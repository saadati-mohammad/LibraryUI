import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

/** Reusable disclosure panel. Projected content remains in the DOM while collapsed. */
@Component({
  selector: 'app-accordion',
  standalone: true,
  templateUrl: './accordion.component.html',
  styleUrl: './accordion.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccordionComponent {
  @Input() panelId = 'appAccordionPanel';
  @Input() title = '';
  @Input() expanded = false;
  @Input() disabled = false;
  @Input() description = '';

  @Output() readonly expandedChange = new EventEmitter<boolean>();

  toggle(): void {
    if (!this.disabled) this.expandedChange.emit(!this.expanded);
  }
  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.toggle();
    }
  }
}
