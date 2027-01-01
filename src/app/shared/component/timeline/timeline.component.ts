import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

export interface TimelineField {
  label: string;
  value: string;
}

export interface TimelineItem {
  id: string | number;
  title: string;
  description?: string;
  meta?: string;
  fields?: TimelineField[];
  state?: 'default' | 'success' | 'warning' | 'danger';
}

/** Ordered, screen-reader-friendly timeline for revisions and activity history. */
@Component({
  selector: 'app-timeline',
  standalone: true,
  templateUrl: './timeline.component.html',
  styleUrl: './timeline.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimelineComponent {
  @Input() items: TimelineItem[] = [];
  @Input() ariaLabel = 'خط زمانی';
  @Input() emptyTitle = '';
  @Input() emptyMessage = '';
}
