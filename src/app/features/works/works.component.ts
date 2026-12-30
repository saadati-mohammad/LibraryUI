import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, Subscription } from 'rxjs';
import { BookItem, BOOK_ITEM_STATUS_LABEL } from '../../core/model/book-item.model';
import { BookModel } from '../../core/model/bookModel';
import { Work, WorkInput } from '../../core/model/work.model';
import { WorkService } from '../../core/service/work.service';
import { apiErrorMessage } from '../../core/util/api-error.util';
import type { UnsavedChangesAware } from '../../core/guard/unsaved-changes.guard';
import { ConfirmationService } from '../../shared/service/confirmation.service';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { EmptyStateComponent } from '../../shared/component/empty-state/empty-state.component';
import { LoadingStateComponent } from '../../shared/component/loading-state/loading-state.component';
import { PaginationComponent } from '../../shared/component/pagination/pagination.component';

@Component({
  selector: 'app-works', imports: [FormsModule, RouterLink, InlineAlertComponent, EmptyStateComponent, LoadingStateComponent, PaginationComponent],
  templateUrl: './works.component.html', changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './works.component.css',
})
export class WorksComponent implements OnInit, UnsavedChangesAware {
  private readonly api = inject(WorkService);
  private readonly confirm = inject(ConfirmationService);
  private readonly destroy = inject(DestroyRef);
  private listSubscription?: Subscription;
  private detailSubscription?: Subscription;
  readonly labels = BOOK_ITEM_STATUS_LABEL;
  query = ''; page = 0; pages = 0; works: Work[] = [];
  listLoading = false; listError = '';
  selected: Work | null = null; editions: BookModel[] = []; items: BookItem[] = [];
  detailPage = 0; detailPages = 0; detailLoading = false; detailError = '';
  saving = false; actionError = ''; message = ''; editingId: number | null = null;
  title = ''; subject = ''; description = '';
  private draftBaseline: { title: string; subject: string; description: string } | null = null;

  get unsavedChangesMessage(): string {
    return 'اطلاعات اثر هنوز ذخیره نشده است؛ با ترک صفحه پیش‌نویس از بین می‌رود. صفحه را ترک می‌کنید؟';
  }

  hasUnsavedChanges(): boolean {
    if (this.saving) return true;
    const current = {
      title: this.title.trim(),
      subject: this.subject.trim(),
      description: this.description.trim(),
    };
    if (this.editingId !== null && this.draftBaseline) {
      return current.title !== this.draftBaseline.title
        || current.subject !== this.draftBaseline.subject
        || current.description !== this.draftBaseline.description;
    }
    return !!(current.title || current.subject || current.description);
  }

  goToListPage(page: number): void {
    if (!Number.isSafeInteger(page) || page < 0 || page >= this.pages || this.listLoading) return;
    this.loadList(page);
  }

  goToDetailPage(page: number): void {
    if (!this.selected || !Number.isSafeInteger(page) || page < 0 || page >= this.detailPages || this.detailLoading) return;
    this.show(this.selected.id, page);
  }

  dismissListError(): void { this.listError = ''; }
  dismissDetailError(): void { this.detailError = ''; }
  dismissActionError(): void { this.actionError = ''; }

  ngOnInit(): void { this.loadList(); }
  loadList(page = 0): void {
    this.listSubscription?.unsubscribe(); this.listLoading = true; this.listError = '';
    this.listSubscription = this.api.list(this.query.trim(), page).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: result => { this.works = result.content; this.page = result.number; this.pages = result.totalPages; this.listLoading = false; },
      error: error => { this.listLoading = false; this.listError = apiErrorMessage(error, 'فهرست آثار دریافت نشد.'); },
    });
  }
  show(id: number, page = 0): void {
    this.detailSubscription?.unsubscribe(); this.detailLoading = true; this.detailError = '';
    this.detailSubscription = forkJoin({ work: this.api.get(id), editions: this.api.editions(id, page), items: this.api.items(id) })
      .pipe(takeUntilDestroyed(this.destroy)).subscribe({
        next: result => { this.selected = result.work; this.editions = result.editions.content; this.detailPage = result.editions.number; this.detailPages = result.editions.totalPages; this.items = result.items; this.detailLoading = false; },
        error: error => { this.detailLoading = false; this.detailError = apiErrorMessage(error, 'جزئیات اثر دریافت نشد.'); this.selected = null; this.retryDetailId = id; this.retryDetailPage = page; },
      });
  }
  retryDetailId = 0; retryDetailPage = 0;
  edit(work: Work): void {
    this.editingId = work.id;
    this.title = work.title;
    this.subject = work.subject ?? '';
    this.description = work.description ?? '';
    this.draftBaseline = { title: this.title.trim(), subject: this.subject.trim(), description: this.description.trim() };
    this.actionError = '';
  }
  reset(): void { this.editingId = null; this.title = ''; this.subject = ''; this.description = ''; this.draftBaseline = null; this.actionError = ''; }
  save(): void {
    if (this.saving) return;
    const title = this.title.trim();
    if (!title) { this.actionError = 'عنوان اثر الزامی است.'; return; }
    const input: WorkInput = { title, subject: this.subject.trim() || null, description: this.description.trim() || null };
    const request = this.editingId != null ? this.api.update(this.editingId, input) : this.api.create(input);
    this.saving = true; this.actionError = ''; this.message = '';
    request.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: work => { this.saving = false; this.reset(); this.message = 'اثر ذخیره شد.'; this.loadList(); this.show(work.id); },
      error: error => { this.saving = false; this.actionError = apiErrorMessage(error, 'ذخیرهٔ اثر انجام نشد.'); },
    });
  }
  async remove(work: Work): Promise<void> {
    if (this.saving) return;
    this.saving = true;
    let ok = false;
    try {
      ok = await this.confirm.confirm({ title: 'حذف اثر', message: `اثر «${work.title}» حذف و ویرایش‌های مرتبط از آن جدا می‌شوند؛ کتاب‌ها، نسخه‌ها و امانت‌ها حذف نمی‌شوند. ادامه می‌دهید؟`, confirmLabel: 'حذف اثر' });
    } catch {
      this.saving = false;
      this.actionError = 'پنجرهٔ تأیید باز نشد؛ هیچ اثری حذف نشد.';
      return;
    }
    if (!ok || this.destroy.destroyed) { this.saving = false; return; }
    this.actionError = ''; this.message = '';
    this.api.delete(work.id).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => { this.saving = false; this.selected = null; this.reset(); this.message = 'اثر حذف شد و کتاب‌های مرتبط حفظ شدند.'; this.loadList(); },
      error: error => { this.saving = false; this.actionError = apiErrorMessage(error, 'حذف اثر انجام نشد.'); },
    });
  }
}
