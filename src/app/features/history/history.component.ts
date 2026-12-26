import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/util/api-error.util';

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
  message: [{ key: 'subject', label: 'موضوع' }, { key: 'messageStatus', label: 'وضعیت' }, { key: 'sender', label: 'فرستنده' }, { key: 'recipient', label: 'گیرنده' }],
};
@Component({ selector: 'app-history', imports: [RouterLink], changeDetection: ChangeDetectionStrategy.Eager, templateUrl: './history.component.html', styleUrl: '../admin/admin-page.css' })
export class HistoryComponent implements OnInit {
  private readonly route = inject(ActivatedRoute); private readonly http = inject(HttpClient); private readonly destroy = inject(DestroyRef);
  private request?: Subscription;
  type: HistoryType | null = null; id = 0; rows: DisplayRevision[] = []; loading = false; error = '';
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
        this.rows = values.map(value => ({ revision: value.revision, fields: FIELDS[type].flatMap(field => {
          const item = value.entity?.[field.key];
          return item === null || item === undefined || !['string', 'number', 'boolean'].includes(typeof item) ? [] : [{ label: field.label, value: String(item) }];
        }) }));
        this.loading = false;
      },
      error: error => { this.loading = false; this.error = apiErrorMessage(error, 'تاریخچه دریافت نشد.'); },
    });
  }
}
