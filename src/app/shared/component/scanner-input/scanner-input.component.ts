import { Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { KeyboardWedgeScannerDirective } from '../../directive/keyboard-wedge-scanner.directive';
import type { InputDeviceRuntimeProfile } from '../../../core/model/input-device.model';

/**
 * Shared keyboard-wedge input used by circulation, inventory and catalogue workflows.
 * Camera and phone-relay sessions remain owned by the feature that starts them.
 */
@Component({
  selector: 'app-scanner-input',
  standalone: true,
  imports: [KeyboardWedgeScannerDirective],
  templateUrl: './scanner-input.component.html',
  styleUrl: './scanner-input.component.css',
})
export class ScannerInputComponent {
  @ViewChild('inputElement') private inputElement?: ElementRef<HTMLInputElement>;
  @Input({ required: true }) inputId = '';
  @Input() label = '';
  @Input() name = '';
  @Input() ariaLabel = '';
  @Input() hint = '';
  @Input() describedBy = '';
  @Input() value = '';
  @Input() placeholder = '';
  @Input() autocomplete = 'off';
  @Input() inputMode = 'text';
  @Input() direction: 'ltr' | 'rtl' | 'auto' = 'auto';
  @Input() maxLength: number | null = null;
  @Input() required = false;
  @Input() disabled = false;
  @Input() invalid = false;
  @Input() profile: InputDeviceRuntimeProfile | null | false = null;
  @Input() inputClass = '';

  @Output() readonly valueChange = new EventEmitter<string>();
  @Output() readonly scanDetected = new EventEmitter<string>();
  @Output() readonly scanRejected = new EventEmitter<string>();
  @Output() readonly enterPressed = new EventEmitter<void>();

  focus(): void { this.inputElement?.nativeElement.focus(); }

  get hintId(): string | null {
    return this.hint ? `${this.inputId}-hint` : null;
  }

  get ariaDescribedBy(): string | null {
    const ids = [this.describedBy, this.hintId].filter((value): value is string => !!value);
    return ids.length ? [...new Set(ids)].join(' ') : null;
  }

  onInput(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement) this.valueChange.emit(target.value);
  }

  onScanDetected(value: string): void {
    this.value = '';
    this.valueChange.emit('');
    this.scanDetected.emit(value);
  }
}
