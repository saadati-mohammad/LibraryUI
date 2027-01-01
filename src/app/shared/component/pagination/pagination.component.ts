import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ButtonComponent } from '../../../ui/button/button.component';

/** Small accessible pagination control shared by public and member lists. */
@Component({
  selector: 'app-pagination',
  standalone: true,
  imports: [ButtonComponent],
  templateUrl: './pagination.component.html',
  styleUrl: './pagination.component.css',
})
export class PaginationComponent {
  @Input() currentPage = 0;
  @Input() totalPages = 0;
  @Input() label = 'صفحه‌بندی';
  @Input() compact = false;
  @Input() disabled = false;

  @Output() readonly pageChange = new EventEmitter<number>();

  get validPage(): number {
    return Number.isSafeInteger(this.currentPage) && this.currentPage >= 0
      ? this.currentPage
      : 0;
  }

  get validPages(): number {
    return Number.isSafeInteger(this.totalPages) && this.totalPages > 0
      ? this.totalPages
      : 0;
  }

  get canGoPrevious(): boolean {
    return !this.disabled && this.validPage > 0;
  }

  get canGoNext(): boolean {
    return !this.disabled && this.validPages > 0 && this.validPage + 1 < this.validPages;
  }

  get pageSummary(): string {
    if (!this.validPages) return 'صفحه‌ای برای نمایش وجود ندارد';
    const format = (value: number): string => new Intl.NumberFormat('fa-IR').format(value);
    return `صفحهٔ ${format(this.validPage + 1)} از ${format(this.validPages)}`;
  }

  previous(): void {
    if (this.canGoPrevious) this.pageChange.emit(this.validPage - 1);
  }

  next(): void {
    if (this.canGoNext) this.pageChange.emit(this.validPage + 1);
  }
}
