import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

export type AppButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'link';
export type AppButtonSize = 'small' | 'medium' | 'large';

/** Native-button wrapper with a consistent variant, loading and disabled contract. */
@Component({
  selector: 'app-button',
  standalone: true,
  templateUrl: './button.component.html',
  styleUrl: './button.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ButtonComponent {
  @Input() type: 'button' | 'submit' | 'reset' = 'button';
  @Input() variant: AppButtonVariant = 'primary';
  @Input() size: AppButtonSize = 'medium';
  @Input() disabled = false;
  @Input() loading = false;
  @Input() block = false;
  @Input() ariaLabel: string | null = null;

  @Output() readonly pressed = new EventEmitter<MouseEvent>();

  get isDisabled(): boolean { return this.disabled || this.loading; }
  onPressed(event: MouseEvent): void {
    if (!this.isDisabled) this.pressed.emit(event);
  }
}
