import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { BOOK_ITEM_STATUS_LABEL, BookItem, BookItemStatus } from '../../core/model/book-item.model';
import { BookModel } from '../../core/model/bookModel';
import { BookItemService } from '../../core/service/book-item.service';
import { BookService } from '../../core/service/book.service';
import { PrintLabelsComponent } from '../../shared/component/print-labels/print-labels.component';
import { ConfirmationService } from '../../shared/service/confirmation.service';
import { BatchOperationsService } from '../../core/service/batch-operations.service';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { EmptyStateComponent } from '../../shared/component/empty-state/empty-state.component';
import { LoadingStateComponent } from '../../shared/component/loading-state/loading-state.component';
import { BreadcrumbItem, BreadcrumbsComponent } from '../../shared/component/breadcrumbs/breadcrumbs.component';
import { SelectComponent } from '../../ui/select/select.component';
import { CheckboxComponent } from '../../ui/checkbox/checkbox.component';

@Component({
  selector: 'app-book-items',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, RouterLink, PrintLabelsComponent, InlineAlertComponent, EmptyStateComponent, LoadingStateComponent, BreadcrumbsComponent, SelectComponent, CheckboxComponent],
  templateUrl: './book-items.component.html',
  styles: [`
    .items-page { max-width: 1100px; margin: 0 auto; padding: 1.5rem 1rem 4rem; }
    .surface { background: var(--app-light-bg-secondary); color: var(--app-light-text-primary); border: 1px solid var(--app-light-border-color); border-radius: 12px; padding: 1rem; margin-block: 1rem; }
    .fields { display: flex; flex-wrap: wrap; gap: 1rem; align-items: end; }
    label { display: grid; gap: .35rem; font-weight: 600; }
    input, select { border: 1px solid var(--app-light-border-color-stronger); border-radius: 6px; padding: .6rem; background: var(--app-light-bg-secondary); color: var(--app-light-text-primary); min-height: 44px; }
    button, .back { border-radius: 6px; min-height: 44px; padding: .6rem 1rem; background: var(--app-brand-primary); color: var(--app-on-brand); border: 0; cursor: pointer; text-decoration: none; }
    button:disabled { opacity: .55; cursor: not-allowed; }
    .back { display: inline-flex; align-items: center; }
    .notice { padding: .75rem; border-radius: 8px; background: var(--app-light-bg-tertiary); }
    .error { border: 2px solid var(--app-danger-text); }
    .item { border-block-start: 1px solid var(--app-light-border-color); padding-block: 1rem; }
    .item h3 { margin-block: 0 .5rem; }
    .item p { margin-block: .3rem; }
  `],
})
export class BookItemsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly books = inject(BookService);
  private readonly service = inject(BookItemService);
  private readonly batch = inject(BatchOperationsService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly labels = BOOK_ITEM_STATUS_LABEL;
  // Loan status must follow the circulation workflow, not a manual status edit.
  readonly editableStatuses: BookItemStatus[] = ['AVAILABLE', 'ON_HOLD_SHELF', 'IN_REPAIR', 'LOST'];
  readonly batchStatuses: BookItemStatus[] = [...this.editableStatuses, 'WITHDRAWN'];
  readonly drafts: Record<number, BookItemStatus> = {};
  readonly breadcrumbItems: BreadcrumbItem[] = [
    { label: 'کتاب‌ها', url: '/book' },
    { label: 'نسخه‌های فیزیکی' },
  ];
  bookId = 0;
  book: BookModel | null = null;
  items: BookItem[] = [];
  readonly selectedLabelIds = new Set<number>();
  labelItems: BookItem[] = [];
  toggleLabel(item: BookItem, checked: boolean): void { if (checked) this.selectedLabelIds.add(item.id); else this.selectedLabelIds.delete(item.id); this.labelItems = []; }

  setBatchStatus(value: string): void {
    if (this.batchStatuses.includes(value as BookItemStatus)) this.batchStatus = value as BookItemStatus;
  }
  setDraftStatus(id: number, value: string): void {
    if (this.editableStatuses.includes(value as BookItemStatus)) this.drafts[id] = value as BookItemStatus;
  }

  // Row 46: bulk status/location over the label-selected copies.
  batchStatus: BookItemStatus = 'AVAILABLE';
  batchLocation = '';
  get selectedCount(): number { return this.selectedLabelIds.size; }

  async applyBatchStatus(): Promise<void> {
    const ids = [...this.selectedLabelIds];
    if (this.saving || this.loading || !ids.length) return;
    if (this.batchStatus === 'WITHDRAWN') {
      const confirmed = await this.confirmation.confirm({
        title: 'خارج کردن گروهی نسخه‌ها از گردش',
        message: `${ids.length} نسخهٔ انتخاب‌شده غیرفعال می‌شوند و دیگر قابل امانت نیستند. ادامه می‌دهید؟`,
        confirmLabel: 'خارج کردن از گردش',
      });
      if (!confirmed || this.destroyRef.destroyed) return;
    }
    this.saving = true; this.operationError = ''; this.message = '';
    this.batch.updateStatus(ids, this.batchStatus).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.saving = false; this.message = `وضعیت ${result.updated} نسخه به‌صورت گروهی تغییر کرد.`; this.load(); },
      error: (error: unknown) => this.fail(error),
    });
  }

  applyBatchLocation(): void {
    const ids = [...this.selectedLabelIds];
    const location = this.batchLocation.trim();
    if (this.saving || this.loading || !ids.length || !location) return;
    this.saving = true; this.operationError = ''; this.message = '';
    this.batch.updateLocation(ids, location).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.saving = false; this.message = `محل ${result.updated} نسخه به‌صورت گروهی تغییر کرد.`; this.load(); },
      error: (error: unknown) => this.fail(error),
    });
  }
  showLabels(): void { const selected = this.items.filter(item => this.selectedLabelIds.has(item.id)); if (selected.length > 50) { this.operationError = 'حداکثر ۵۰ نسخه را برای چاپ انتخاب کنید.'; return; } this.labelItems = selected; }

  loading = false;
  saving = false;
  error = '';
  operationError = '';
  message = '';
  barcode = '';
  locationCode = '';
  conditionNote = '';

  ngOnInit(): void {
    this.bookId = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isSafeInteger(this.bookId) || this.bookId <= 0) { this.error = 'شناسهٔ کتاب معتبر نیست.'; return; }
    this.load();
  }

  load(): void {
    if (this.loading || this.saving || !this.bookId) return;
    this.loading = true; this.error = '';
    forkJoin({ book: this.books.getBookById(this.bookId), items: this.service.list(this.bookId) })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: ({ book, items }) => { this.book = book; this.setItems(items); this.loading = false; this.operationError = ''; },
        error: () => { this.loading = false; this.error = 'دریافت کتاب یا نسخه‌ها انجام نشد. اتصال و دسترسی را بررسی کنید.'; },
      });
  }

  create(): void {
    const barcode = this.barcode.trim();
    if (this.saving || this.loading || !this.book || !barcode || barcode.length > 64) {
      if (!barcode || barcode.length > 64) this.operationError = 'بارکد نسخه را وارد کنید؛ حداکثر ۶۴ نویسه.';
      return;
    }
    this.saving = true; this.operationError = ''; this.message = '';
    this.service.create({ bookId: this.bookId, barcode, ...(this.locationCode.trim() ? { locationCode: this.locationCode.trim() } : {}), ...(this.conditionNote.trim() ? { conditionNote: this.conditionNote.trim() } : {}) })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => { this.saving = false; this.barcode = ''; this.locationCode = ''; this.conditionNote = ''; this.message = 'نسخه ثبت شد.'; this.load(); },
        error: (error: unknown) => this.fail(error),
      });
  }

  update(item: BookItem): void {
    const status = this.drafts[item.id];
    if (this.saving || this.loading || !item.active || item.status === 'ON_LOAN' || !this.editableStatuses.includes(status) || status === item.status) return;
    this.saving = true; this.operationError = ''; this.message = '';
    this.service.updateStatus(item.id, status).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.saving = false; this.message = 'وضعیت نسخه تغییر کرد.'; this.load(); },
      error: (error: unknown) => this.fail(error),
    });
  }

  async reconcile(): Promise<void> {
    if (this.saving || this.loading || !this.book) return;
    this.saving = true;
    const confirmed = await this.confirmation.confirm({ title: 'تکمیل نسخه‌ها', message: 'بر اساس تعداد نسخهٔ ثبت‌شده برای کتاب، ردیف‌های کمبود ساخته می‌شوند. امانت‌های قدیمی به نسخه‌ای اختصاص داده نمی‌شوند. ادامه می‌دهید؟', confirmLabel: 'تکمیل نسخه‌ها' });
    if (!confirmed || this.destroyRef.destroyed) { this.saving = false; return; }
    this.operationError = ''; this.message = '';
    this.service.reconcile(this.bookId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: items => { this.setItems(items); this.saving = false; this.message = 'بررسی و تکمیل نسخه‌های کمبود انجام شد.'; },
      error: (error: unknown) => this.fail(error),
    });
  }

  async withdraw(item: BookItem): Promise<void> {
    if (this.saving || this.loading || !item.active || item.status === 'ON_LOAN') return;
    const confirmed = await this.confirmation.confirm({
      title: 'خارج کردن نسخه از گردش',
      message: `نسخهٔ «${item.barcode}» غیرفعال می‌شود و دیگر قابل امانت نیست. ادامه می‌دهید؟`,
      confirmLabel: 'خارج کردن',
    });
    if (!confirmed || this.destroyRef.destroyed) return;
    this.saving = true; this.operationError = ''; this.message = '';
    this.service.withdraw(item.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.saving = false; this.message = 'نسخه از گردش خارج شد.'; this.load(); },
      error: (error: unknown) => this.fail(error),
    });
  }
  private setItems(items: BookItem[]): void {
    this.items = items;
    this.selectedLabelIds.clear(); this.labelItems = [];
    for (const item of items) this.drafts[item.id] = item.status;
  }

  private fail(error: unknown): void {
    this.saving = false;
    this.operationError = error instanceof HttpErrorResponse && error.status === 409
      ? 'تغییر با وضعیت فعلی یا بارکد موجود تداخل دارد. فهرست را بازخوانی کنید.'
      : 'عملیات تأیید نشد. پیش از تلاش دوباره، فهرست را بازخوانی کنید تا از ثبت احتمالی آن مطمئن شوید.';
  }
}
