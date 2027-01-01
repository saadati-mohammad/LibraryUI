import { HttpClient, HttpParams } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { SelectComponent } from '../../ui/select/select.component';

interface ImportPreview { id: number; source: string; status: string; fileName: string | null; totalRows: number | null; validRows: number | null; errorRows: number | null; createdAt: string | null; }
interface Job { id: number; type: string | null; status: string | null; createdAt: string | null; }
@Component({ selector: 'app-migration-preview', imports: [FormsModule, SelectComponent], changeDetection: ChangeDetectionStrategy.Eager, templateUrl: './migration-preview.component.html', styleUrl: '../admin/admin-page.css' })
export class MigrationPreviewComponent implements OnInit {
  private readonly http = inject(HttpClient); private readonly destroy = inject(DestroyRef); private readonly url = `${environment.apiUrl}/admin`;
  readonly sources = ['CSV', 'MARC', 'KOHA', 'EVERGREEN'];
  source = 'CSV'; file: File | null = null; previews: ImportPreview[] = []; jobs: Job[] = [];
  loading = false; jobsLoading = false; saving = false; error = ''; jobsError = ''; operationError = ''; message = '';
  ngOnInit(): void { this.load(); this.loadJobs(); }
  chooseFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.file = input.files?.item(0) ?? null; this.operationError = '';
    if (this.file && this.file.size > 2 * 1024 * 1024) { this.file = null; input.value = ''; this.operationError = 'فایل پیش‌نمایش باید حداکثر ۲ مگابایت باشد.'; }
  }
  load(): void {
    if (this.loading) return;
    this.loading = true; this.error = '';
    this.http.get<ImportPreview[]>(`${this.url}/migration-import`).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: value => { this.previews = value; this.loading = false; },
      error: error => { this.loading = false; this.error = apiErrorMessage(error, 'فهرست پیش‌نمایش‌ها دریافت نشد.'); },
    });
  }
  loadJobs(): void {
    if (this.jobsLoading) return;
    this.jobsLoading = true; this.jobsError = '';
    this.http.get<Job[]>(`${this.url}/jobs`).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: value => { this.jobs = value; this.jobsLoading = false; },
      error: error => { this.jobsLoading = false; this.jobsError = apiErrorMessage(error, 'فهرست کارها دریافت نشد.'); },
    });
  }
  preview(): void {
    const file = this.file;
    if (this.saving) return;
    if (!file || !file.size || file.size > 2 * 1024 * 1024 || !this.sources.includes(this.source)) { this.operationError = 'یک فایل غیرخالی و منبع معتبر انتخاب کنید.'; return; }
    const body = new FormData(); body.append('file', file, file.name);
    const params = new HttpParams().set('source', this.source);
    this.saving = true; this.operationError = ''; this.message = '';
    this.http.post<ImportPreview>(`${this.url}/migration-import/preview`, body, { params }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => { this.saving = false; this.message = 'پیش‌نمایش ثبت شد؛ هیچ دادهٔ کتابخانه‌ای وارد نشده است.'; this.load(); this.loadJobs(); },
      error: error => { this.saving = false; this.operationError = `${apiErrorMessage(error, 'پیش‌نمایش ممکن نشد.')} پیش از تلاش مجدد فهرست را بازخوانی کنید؛ ممکن است رکورد پیش‌نمایش ثبت شده باشد.`; },
    });
  }
}
