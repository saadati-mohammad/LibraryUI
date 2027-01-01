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
  applied = { entityType: '' };
  page = 0;
  requestPage = 0;
  pages = 0;
  loading = false;
  error = '';

  ngOnInit(): void {
    this.search();
  }

  search(): void {
    if (this.loading) return;
    this.applied = { entityType: this.entityType.trim() };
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


  private buildParams(page?: number): HttpParams {
    let params = new HttpParams();
    if (page !== undefined) params = params.set('page', page).set('size', 20);
    if (this.applied.entityType) params = params.set('entityType', this.applied.entityType);
    return params;
  }
}
