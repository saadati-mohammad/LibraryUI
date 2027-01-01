import { HttpClient, HttpParams } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin, Subscription } from 'rxjs';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { normalizePersianSearch } from '../../core/util/persian-text.util';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { EmptyStateComponent } from '../../shared/component/empty-state/empty-state.component';
import { LoadingStateComponent } from '../../shared/component/loading-state/loading-state.component';
import { SelectComponent } from '../../ui/select/select.component';

interface Authority { id: number; name: string; }
interface Contributor { id: number; author: Authority | null; role: string | null; order: number | null; }
interface BookSubject { id: number; subject: Authority | null; }

@Component({ selector: 'app-book-authorities', imports: [FormsModule, RouterLink, InlineAlertComponent, EmptyStateComponent, LoadingStateComponent, SelectComponent], changeDetection: ChangeDetectionStrategy.Eager, templateUrl: './book-authorities.component.html', styleUrl: '../admin/admin-page.css' })
export class BookAuthoritiesComponent implements OnInit {
  private readonly http = inject(HttpClient); private readonly route = inject(ActivatedRoute); private readonly destroy = inject(DestroyRef);
  private readonly base = `${environment.apiUrl}/catalog`; private searchAuthor?: Subscription; private searchSubject?: Subscription;
  bookId = 0; contributors: Contributor[] = []; bookSubjects: BookSubject[] = []; authors: Authority[] = []; subjects: Authority[] = [];
  authorQuery = ''; subjectQuery = ''; authorId: number | null = null; subjectId: number | null = null; role = 'AUTHOR'; order: number | null = null;
  loading = false; authorLoading = false; subjectLoading = false; saving = false; error = ''; authorError = ''; subjectError = ''; operationError = ''; message = '';
  selectAuthor(value: string): void {
    this.authorId = /^\d+$/.test(value) ? Number(value) : null;
  }
  selectSubject(value: string): void {
    this.subjectId = /^\d+$/.test(value) ? Number(value) : null;
  }

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id')); this.bookId = Number.isSafeInteger(id) && id > 0 ? id : 0;
    if (this.bookId) { this.load(); this.findAuthors(); this.findSubjects(); } else this.error = 'شناسهٔ کتاب معتبر نیست.';
  }
  load(): void {
    if (!this.bookId || this.loading) return;
    this.loading = true; this.error = '';
    forkJoin({ contributors: this.http.get<Contributor[]>(`${this.base}/books/${this.bookId}/contributors`), subjects: this.http.get<BookSubject[]>(`${this.base}/books/${this.bookId}/subjects`) }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: value => { this.contributors = value.contributors; this.bookSubjects = value.subjects; this.loading = false; },
      error: error => { this.loading = false; this.error = apiErrorMessage(error, 'روابط کتاب دریافت نشد.'); },
    });
  }
  findAuthors(): void {
    this.searchAuthor?.unsubscribe(); this.authorLoading = true; this.authorError = ''; this.authorId = null;
    const q = normalizePersianSearch(this.authorQuery); const params = q ? new HttpParams().set('q', q) : new HttpParams();
    this.searchAuthor = this.http.get<Authority[]>(`${this.base}/authors`, { params }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: value => { this.authors = value; this.authorLoading = false; }, error: error => { this.authorLoading = false; this.authorError = apiErrorMessage(error, 'پدیدآورندگان دریافت نشدند.'); },
    });
  }
  findSubjects(): void {
    this.searchSubject?.unsubscribe(); this.subjectLoading = true; this.subjectError = ''; this.subjectId = null;
    const q = normalizePersianSearch(this.subjectQuery); const params = q ? new HttpParams().set('q', q) : new HttpParams();
    this.searchSubject = this.http.get<Authority[]>(`${this.base}/subjects`, { params }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: value => { this.subjects = value; this.subjectLoading = false; }, error: error => { this.subjectLoading = false; this.subjectError = apiErrorMessage(error, 'موضوع‌ها دریافت نشدند.'); },
    });
  }
  dismissError(): void { this.error = ''; }
  dismissAuthorError(): void { this.authorError = ''; }
  dismissSubjectError(): void { this.subjectError = ''; }
  dismissOperationError(): void { this.operationError = ''; }

  addContributor(): void {
    if (this.saving || this.loading) return;
    const id = Number(this.authorId);
    if (!Number.isSafeInteger(id) || id <= 0 || !this.authors.some(author => author.id === id) || !['AUTHOR', 'TRANSLATOR', 'EDITOR', 'ILLUSTRATOR'].includes(this.role) || (this.order !== null && (!Number.isInteger(this.order) || this.order < 0 || this.order > 2147483647))) { this.operationError = 'پدیدآورنده، نقش و ترتیب معتبر را انتخاب کنید.'; return; }
    this.saving = true; this.message = ''; this.operationError = '';
    this.http.post<Contributor>(`${this.base}/books/${this.bookId}/contributors`, { authorId: id, role: this.role, order: this.order }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => { this.saving = false; this.authorId = null; this.order = null; this.message = 'رابطه ثبت شد.'; this.load(); },
      error: error => { this.saving = false; this.operationError = `${apiErrorMessage(error, 'ثبت رابطه ممکن نشد.')} پیش از تکرار، روابط را بازخوانی کنید.`; },
    });
  }
  addSubject(): void {
    if (this.saving || this.loading) return;
    const id = Number(this.subjectId);
    if (!Number.isSafeInteger(id) || id <= 0 || !this.subjects.some(subject => subject.id === id)) { this.operationError = 'موضوع معتبر را انتخاب کنید.'; return; }
    this.saving = true; this.message = ''; this.operationError = '';
    this.http.post<BookSubject>(`${this.base}/books/${this.bookId}/subjects`, { subjectId: id }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => { this.saving = false; this.subjectId = null; this.message = 'موضوع ثبت شد.'; this.load(); },
      error: error => { this.saving = false; this.operationError = `${apiErrorMessage(error, 'ثبت موضوع ممکن نشد.')} پیش از تکرار، روابط را بازخوانی کنید.`; },
    });
  }
}
