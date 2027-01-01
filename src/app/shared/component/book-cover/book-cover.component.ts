import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, signal } from '@angular/core';
import { coverColor } from '../../../core/util/cover-color.util';

/** Shared fixed-ratio cover with lazy loading, blur-up and a reliable placeholder. */
@Component({
  selector: 'app-book-cover',
  standalone: true,
  templateUrl: './book-cover.component.html',
  styleUrl: './book-cover.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BookCoverComponent implements OnChanges {
  @Input() title = '';
  @Input() src: string | null = null;
  @Input() hasImage = false;
  @Input() loading: 'eager' | 'lazy' = 'lazy';
  @Input() fetchPriority: 'high' | 'low' | 'auto' = 'auto';
  @Input() aspectRatio = '3 / 4';
  @Input() fallbackLabel = 'کتابخانه';
  @Input() fit: 'cover' | 'contain' = 'cover';

  @Output() readonly loadError = new EventEmitter<void>();

  readonly loaded = signal(false);
  readonly failed = signal(false);

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['src'] || changes['hasImage']) {
      this.loaded.set(false);
      this.failed.set(false);
    }
  }

  get initials(): string {
    return this.title.trim()
      .split(/\s+/u)
      .filter(Boolean)
      .slice(0, 2)
      .map(word => Array.from(word)[0])
      .join('') || 'ک';
  }

  get backgroundColor(): string { return coverColor(this.title); }

  onLoad(): void { this.loaded.set(true); }

  onError(): void {
    this.failed.set(true);
    this.loaded.set(false);
    this.loadError.emit();
  }
}
