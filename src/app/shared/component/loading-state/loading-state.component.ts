import { Component, Input } from '@angular/core';

/** Consistent, low-noise loading feedback for page and section content. */
@Component({
  selector: 'app-loading-state',
  standalone: true,
  templateUrl: './loading-state.component.html',
  styleUrl: './loading-state.component.css',
})
export class LoadingStateComponent {
  @Input() message = 'در حال بارگذاری…';
  @Input() size: 'small' | 'medium' | 'large' = 'medium';
  @Input() inline = false;
  @Input() align: 'start' | 'center' = 'center';
}
