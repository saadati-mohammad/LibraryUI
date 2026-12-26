import { Directive, ElementRef, HostListener, inject, Input, OnChanges } from '@angular/core';

/** Auto-growing textarea (row 105): height follows content, capped by maxHeight. */
@Directive({ selector: 'textarea[appAutosizeTextarea]', standalone: true })
export class AutosizeTextareaDirective implements OnChanges {
  @Input() maxHeight = 320;
  private readonly host = inject<ElementRef<HTMLTextAreaElement>>(ElementRef);

  ngOnChanges(): void { this.resize(); }

  @HostListener('input')
  onInput(): void { this.resize(); }

  private resize(): void {
    const el = this.host.nativeElement;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, this.maxHeight)}px`;
    el.style.overflowY = el.scrollHeight > this.maxHeight ? 'auto' : 'hidden';
  }
}
