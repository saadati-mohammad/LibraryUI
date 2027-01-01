import { HttpClient, HttpParams } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { PaginatedResponse } from '../../core/model/paginated-response.model';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { EmptyStateComponent } from '../../shared/component/empty-state/empty-state.component';
import { LoadingStateComponent } from '../../shared/component/loading-state/loading-state.component';
import { PaginationComponent } from '../../shared/component/pagination/pagination.component';

interface AuditEvent {
  id: number;
  actorUsername: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  detailJson: string | null;
  createdAt: string;
}

@Component({
  selector: 'app-audit',
  imports: [FormsModule, InlineAlertComponent, EmptyStateComponent, LoadingStateComponent, PaginationComponent],
  changeDetection: ChangeDetectionStrategy.Default,
  templateUrl: './audit.component.html',
  styleUrl: '../admin/admin-page.css',
})
export class AuditComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly destroy = inject(DestroyRef);
  private readonly url = `${environment.apiUrl}/admin/audit-events`;

  events: AuditEvent[] = [];
  entityType = '';
  action = '';
  actor = '';
  fromDate = '';
  toDate = '';
  applied = { entityType: '', action: '', actor: '', fromTime: '', toTime: '' };
  page = 0;
  requestPage = 0;
  pages = 0;
  loading = false;
  exporting = false;
  error = '';
  exportError = '';

  ngOnInit(): void {
    this.search();
  }

  search(): void {
    if (this.loading) return;
    if (this.fromDate && this.toDate && this.fromDate > this.toDate) {
      this.error = 'تاریخ شروع باید قبل از تاریخ پایان باشد.';
      return;
    }
    this.applied = {
      entityType: this.entityType.trim(),
      action: this.action.trim(),
      actor: this.actor.trim(),
      fromTime: this.fromDate ? new Date(`${this.fromDate}T00:00:00`).toISOString() : '',
      toTime: this.toDate ? new Date(`${this.toDate}T23:59:59.999`).toISOString() : '',
    };
    this.error = '';
    this.load(0);
  }

  load(page: number): void {
    if (this.loading || page < 0) return;
    this.loading = true;
    this.error = '';
    this.events = [];
    this.requestPage = page;
    const params = this.buildParams(page);
    this.http.get<PaginatedResponse<AuditEvent>>(this.url, { params })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: value => {
          this.events = value.content;
          this.page = value.number;
          this.pages = value.totalPages;
          this.loading = false;
        },
        error: error => {
          this.loading = false;
          this.error = apiErrorMessage(error, 'رویدادها دریافت نشدند.');
        },
      });
  }

  goToPage(page: number): void {
    if (!Number.isSafeInteger(page) || page < 0 || page >= this.pages || this.loading) return;
    this.load(page);
  }

  dismissError(): void { this.error = ''; }
  dismissExportError(): void { this.exportError = ''; }

  exportCsv(): void {
    if (this.exporting) return;
    this.exporting = true;
    this.exportError = '';
    this.http.get(`${this.url}/export`, {
      params: this.buildParams(),
      responseType: 'blob',
    }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: blob => {
        this.exporting = false;
        if (typeof document === 'undefined' || typeof URL === 'undefined') {
          this.exportError = 'مرورگر امکان ذخیرهٔ فایل را فراهم نکرد.';
          return;
        }
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = 'audit-events.csv';
        anchor.hidden = true;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
      },
      error: error => {
        this.exporting = false;
        this.exportError = apiErrorMessage(error, 'خروجی CSV دریافت نشد.');
      },
    });
  }

  private buildParams(page?: number): HttpParams {
    let params = new HttpParams();
    if (page !== undefined) params = params.set('page', page).set('size', 20);
    const filters = this.applied;
    if (filters.entityType) params = params.set('entityType', filters.entityType);
    if (filters.action) params = params.set('action', filters.action);
    if (filters.actor) params = params.set('actor', filters.actor);
    if (filters.fromTime) params = params.set('fromTime', filters.fromTime);
    if (filters.toTime) params = params.set('toTime', filters.toTime);
    return params;
  }
}
