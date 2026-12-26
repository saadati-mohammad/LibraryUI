import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, Subscription } from 'rxjs';
import { BookItem, BOOK_ITEM_STATUS_LABEL } from '../../core/model/book-item.model';
import { BookModel } from '../../core/model/bookModel';
import { Work, WorkInput } from '../../core/model/work.model';
import { WorkService } from '../../core/service/work.service';
import { ConfirmationService } from '../../shared/service/confirmation.service';

@Component({
  selector: 'app-works', imports: [FormsModule, RouterLink],
  templateUrl: './works.component.html', changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .page{max-width:1100px;margin:auto;padding:1.5rem 1rem 4rem}.panel{background:var(--app-light-bg-secondary);color:var(--app-light-text-primary);border:1px solid var(--app-light-border-color);border-radius:12px;padding:1rem;margin-block:1rem}
    .fields,.row{display:flex;flex-wrap:wrap;gap:.7rem;align-items:end}label{display:grid;gap:.35rem;font-weight:600}input,textarea{border:1px solid var(--app-light-border-color-stronger);border-radius:6px;padding:.6rem;color:var(--app-light-text-primary);background:var(--app-light-bg-secondary);min-height:44px;max-width:100%}button,.back{border-radius:6px;min-height:44px;padding:.6rem 1rem;background:var(--app-brand-primary);color:var(--app-on-brand);border:0;cursor:pointer;text-decoration:none}button:disabled{opacity:.55;cursor:not-allowed}.back{display:inline-flex}.record{border-top:1px solid var(--app-light-border-color);padding-block:1rem}.error{border:2px solid var(--app-danger-text);padding:.7rem}.muted{opacity:.8}
  `],
})
export class WorksComponent implements OnInit {
  private readonly api = inject(WorkService);
  private readonly confirm = inject(ConfirmationService);
  private readonly destroy = inject(DestroyRef);
  private listSubscription?: Subscription;
  private detailSubscription?: Subscription;
  readonly labels = BOOK_ITEM_STATUS_LABEL;
  query = ''; page = 0; pages = 0; works: Work[] = [];
  listLoading = false; listError = false;
  selected: Work | null = null; editions: BookModel[] = []; items: BookItem[] = [];
  detailPage = 0; detailPages = 0; detailLoading = false; detailError = false;
  saving = false; actionError = ''; message = ''; editingId: number | null = null;
  title = ''; subject = ''; description = '';

  ngOnInit(): void { this.loadList(); }
  loadList(page = 0): void {
    this.listSubscription?.unsubscribe(); this.listLoading = true; this.listError = false;
    this.listSubscription = this.api.list(this.query.trim(), page).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: result => { this.works = result.content; this.page = result.number; this.pages = result.totalPages; this.listLoading = false; },
      error: () => { this.listLoading = false; this.listError = true; },
    });
  }
  show(id: number, page = 0): void {
    this.detailSubscription?.unsubscribe(); this.detailLoading = true; this.detailError = false;
    this.detailSubscription = forkJoin({ work: this.api.get(id), editions: this.api.editions(id, page), items: this.api.items(id) })
      .pipe(takeUntilDestroyed(this.destroy)).subscribe({
        next: result => { this.selected = result.work; this.editions = result.editions.content; this.detailPage = result.editions.number; this.detailPages = result.editions.totalPages; this.items = result.items; this.detailLoading = false; },
        error: () => { this.detailLoading = false; this.detailError = true; this.selected = null; this.retryDetailId = id; this.retryDetailPage = page; },
      });
  }
  retryDetailId = 0; retryDetailPage = 0;
  edit(work: Work): void { this.editingId = work.id; this.title = work.title; this.subject = work.subject ?? ''; this.description = work.description ?? ''; this.actionError = ''; }
  reset(): void { this.editingId = null; this.title = ''; this.subject = ''; this.description = ''; this.actionError = ''; }
  save(): void {
    if (this.saving) return;
    const title = this.title.trim();
    if (!title) { this.actionError = 'عنوان اثر الزامی است.'; return; }
    const input: WorkInput = { title, subject: this.subject.trim() || null, description: this.description.trim() || null };
    const request = this.editingId != null ? this.api.update(this.editingId, input) : this.api.create(input);
    this.saving = true; this.actionError = ''; this.message = '';
    request.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: work => { this.saving = false; this.reset(); this.message = 'اثر ذخیره شد.'; this.loadList(); this.show(work.id); },
      error: () => { this.saving = false; this.actionError = 'ذخیرهٔ اثر انجام نشد؛ اتصال و دسترسی را بررسی کنید.'; },
    });
  }
  async remove(work: Work): Promise<void> {
    if (this.saving) return;
    this.saving = true;
    const ok = await this.confirm.confirm({ title: 'حذف اثر', message: `اثر «${work.title}» حذف و ویرایش‌های مرتبط از آن جدا می‌شوند؛ کتاب‌ها، نسخه‌ها و امانت‌ها حذف نمی‌شوند. ادامه می‌دهید؟`, confirmLabel: 'حذف اثر' });
    if (!ok || this.destroy.destroyed) { this.saving = false; return; }
    this.actionError = ''; this.message = '';
    this.api.delete(work.id).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => { this.saving = false; this.selected = null; this.reset(); this.message = 'اثر حذف شد و کتاب‌های مرتبط حفظ شدند.'; this.loadList(); },
      error: () => { this.saving = false; this.actionError = 'حذف اثر انجام نشد؛ دوباره تلاش کنید.'; },
    });
  }
}
