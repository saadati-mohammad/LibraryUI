import { Component, EventEmitter, Input, Output } from '@angular/core';

export interface StepperStep {
  label: string;
  description?: string;
}

/** Visual navigation for multi-step forms; owning pages retain validation and transition rules. */
@Component({
  selector: 'app-stepper',
  standalone: true,
  templateUrl: './stepper.component.html',
  styleUrl: './stepper.component.css',
})
export class StepperComponent {
  @Input({ required: true }) steps: StepperStep[] = [];
  @Input() currentStep = 0;
  @Input() label = 'مراحل تکمیل فرم';
  @Input() disabled = false;

  @Output() readonly stepSelected = new EventEmitter<number>();

  select(index: number): void {
    if (this.disabled || !Number.isSafeInteger(index) || index < 0 || index >= this.steps.length) return;
    if (index === this.currentStep) return;
    this.stepSelected.emit(index);
  }
}
