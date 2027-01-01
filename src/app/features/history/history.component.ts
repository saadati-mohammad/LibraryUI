import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { parseIsoDate } from '../../core/util/date.util';
import { formatFaNumber } from '../../core/util/persian-text.util';
import { BreadcrumbItem, BreadcrumbsComponent } from '../../shared/component/breadcrumbs/breadcrumbs.component';
import { TimelineItem, TimelineComponent } from '../../shared/component/timeline/timeline.component';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { LoadingStateComponent } from '../../shared/component/loading-state/loading-state.component';
import { EmptyStateComponent } from '../../shared/component/empty-state/empty-state.component';

type HistoryType = 'book' | 'person' | 'loan' | 'reservation' | 'message';
interface Revision { revision: number; entity: Record<string, unknown> | null; }
interface DisplayRevision { revision: number; fields: { label: string; value: string }[]; }

// Deliberately do not render arbitrary entity graphs, credentials, personal notes or other sensitive fields.
const FIELDS: Record<HistoryType, { key: string; label: string }[]> = {
  book: [{ key: 'title', label: 'عنوان' }, { key: 'author', label: 'نویسنده' }, { key: 'isbn', label: 'شابک' }, { key: 'active', label: 'فعال' }],
  person: [{ key: 'active', label: 'فعال' }, { key: 'membershipType', label: 'نوع عضویت' }],
  loan: [{ key: 'status', label: 'وضعیت' }, { key: 'loanDate', label: 'تاریخ امانت' }, { key: 'dueDate', label: 'سررسید' }, { key: 'returnDate', label: 'تاریخ بازگشت' }],
  reservation: [{ key: 'status', label: 'وضعیت' }, { key: 'reservationDate', label: 'تاریخ رزرو' }],
  // Row 193: message body is private correspondence and deliberately excluded.
  message: [{ key: 'subject', label: 'موضوع' }, { key: 'messageStatus', label: 'وضعیت' }],
};
@Component({ selector: 'app-history', imports: [RouterLink, BreadcrumbsComponent, TimelineComponent, InlineAlertComponent, LoadingStateComponent, EmptyStateComponent], changeDetection: ChangeDetectionStrategy.Eager, templateUrl: './history.component.html', styleUrl: '../admin/admin-page.css' })
export class HistoryComponent implements OnInit {
  private readonly route = inject(ActivatedRoute); private readonly http = inject(HttpClient); private readonly destroy = inject(DestroyRef);
  private request?: Subscription;
  type: HistoryType | null = null; id = 0; rows: DisplayRevision[] = []; loading = false; error = '';

  get breadcrumbItems(): BreadcrumbItem[] {
    return [
      { label: 'داشبورد', url: '/dashboard' },
      { label: `${this.recordTypeLabel}‌ها`, url: this.backUrl },
      { label: 'تاریخچه' },
    ];
  }

  get timelineItems(): TimelineItem[] {
    return this.rows.map(row => ({
      id: row.revision,
      title: `نسخهٔ ${this.formatNumber(row.revision)}`,
      fields: row.fields,
    }));
  }

  get recordTypeLabel(): string {
    switch (this.type) {
      case 'book': return 'کتاب';
      case 'person': return 'عضو';
      case 'loan': return 'امانت';
      case 'reservation': return 'رزرو';
      case 'message': return 'پیام';
      default: return 'رکورد';
    }
  }

  get backUrl(): string {
    switch (this.type) {
      case 'book': return '/book';
      case 'person': return '/person';
      case 'loan': return '/loan';
      case 'reservation': return '/reservation';
      case 'message': return '/messages';
      default: return '/dashboard';
    }
  }

  formatNumber(value: number): string {
    return formatFaNumber(value);
  }

  private formatFieldValue(type: HistoryType, key: string, value: string | number | boolean): string {
    if (typeof value === 'boolean') return value ? 'بله' : 'خیر';

    const text = String(value);
    const dateFields = new Set(['loanDate', 'dueDate', 'returnDate', 'reservationDate']);
    if (dateFields.has(key)) {
      const date = parseIsoDate(text);
      if (!date) return 'تاریخ نامعتبر';
      return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        timeZone: 'UTC',
      }).format(date);
    }

    if (key === 'status' || key === 'messageStatus') {
      const labels: Record<string, string> = {
        ON_LOAN: 'در امانت',
        OVERDUE: 'دارای دیرکرد',
        RETURNED: 'بازگشته',
        LOST: 'گم‌شده',
        DAMAGED: 'تحویل‌شده با آسیب',
        CLAIMED_RETURNED: 'ادعای بازگشت؛ نیازمند بررسی',
        PENDING: 'در انتظار',
        WAITING: 'در صف',
        READY: 'آمادهٔ تحویل',
        FULFILLED: 'تحویل‌شده',
        CANCELLED: 'لغوشده',
        SENT: 'ارسال‌شده',
        READ: 'خوانده‌شده',
        FAILED: 'ناموفق',
      };
      return labels[text] ?? 'وضعیت نامشخص';
    }

    if (type === 'person' && key === 'membershipType') {
      const membershipLabels: Record<string, string> = {
        STUDENT: 'دانشجو',
        FACULTY: 'عضو هیئت علمی',
        STAFF: 'کارمند',
        EXTERNAL: 'عضو آزاد',
      };
      return membershipLabels[text] ?? 'نوع عضویت دیگر';
    }

    return text;
  }
  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe(params => {
      const type = params.get('type'); const id = Number(params.get('id'));
      this.type = type && Object.hasOwn(FIELDS, type) ? type as HistoryType : null;
      this.id = Number.isSafeInteger(id) && id > 0 ? id : 0; this.load();
    });
  }
  load(): void {
    this.request?.unsubscribe(); this.rows = []; this.error = '';
    if (!this.type || !this.id) { this.loading = false; this.error = 'نوع یا شناسهٔ رکورد معتبر نیست.'; return; }
    const type = this.type; this.loading = true;
    this.request = this.http.get<Revision[]>(`${environment.apiUrl}/history/${type}/${this.id}`).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: values => {
        this.rows = values
          .filter(value => Number.isSafeInteger(value.revision) && value.revision > 0)
          .sort((a, b) => b.revision - a.revision)
          .map(value => ({
            revision: value.revision,
            fields: FIELDS[type].flatMap(field => {
              const item = value.entity?.[field.key];
              if (item === null || item === undefined || !['string', 'number', 'boolean'].includes(typeof item)) return [];
              return [{ label: field.label, value: this.formatFieldValue(type, field.key, item as string | number | boolean) }];
            }),
          }));
        this.loading = false;
      },
      error: error => { this.loading = false; this.error = apiErrorMessage(error, 'تاریخچه دریافت نشد.'); },
    });
  }
}
