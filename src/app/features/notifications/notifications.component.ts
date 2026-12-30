import { HttpClient, HttpParams } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService } from '../../core/service/auth.service';
import { environment } from '../../../environments/environment';
import { PaginatedResponse } from '../../core/model/paginated-response.model';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { formatFaNumber } from '../../core/util/persian-text.util';
import { NotificationCounterService } from '../../core/service/notification-counter.service';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { LoadingStateComponent } from '../../shared/component/loading-state/loading-state.component';
import { EmptyStateComponent } from '../../shared/component/empty-state/empty-state.component';
interface Notice { id:number; title:string; body:string|null; type:string; createdAt:string; readAt:string|null; }
@Component({selector:'app-notifications',imports:[RouterLink, InlineAlertComponent, LoadingStateComponent, EmptyStateComponent],changeDetection:ChangeDetectionStrategy.Eager,templateUrl: './notifications.component.html', styleUrl: './notifications.component.css' })
export class NotificationsComponent implements OnInit {
 readonly isMember=inject(AuthService).role()?.toUpperCase()==='MEMBER'; private readonly counter=inject(NotificationCounterService); private readonly http=inject(HttpClient);private readonly destroy=inject(DestroyRef);private readonly url=`${environment.apiUrl}/notifications`;
 private listRequest?: Subscription;
 private unreadRequest?: Subscription;
 private listRequestId = 0;
 private unreadRequestId = 0;
 notices: Notice[] = [];
 page = 0;
 pages = 0;
 unread: number | null = null;
 loading = false;
 saving = false;
 error = '';
 ngOnInit(): void {
  this.load();
 }

 load(page = 0): void {
  if (!Number.isSafeInteger(page) || page < 0) return;

  const requestId = ++this.listRequestId;
  const unreadRequestId = ++this.unreadRequestId;
  this.listRequest?.unsubscribe();
  this.unreadRequest?.unsubscribe();
  this.notices = [];
  this.loading = true;
  this.error = '';
  this.unread = null;

  this.listRequest = this.http.get<PaginatedResponse<Notice>>(this.url, {
   params: new HttpParams().set('page', page).set('size', 20),
  }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
   next: value => {
    if (requestId !== this.listRequestId) return;
    this.listRequest = undefined;
    this.notices = value.content;
    this.page = value.number;
    this.pages = value.totalPages;
    this.loading = false;
   },
   error: error => {
    if (requestId !== this.listRequestId) return;
    this.listRequest = undefined;
    this.loading = false;
    this.error = apiErrorMessage(error, 'فهرست اعلان‌ها دریافت نشد.');
   },
  });

  this.unreadRequest = this.http.get<{ count: number }>(`${this.url}/unread-count`)
   .pipe(takeUntilDestroyed(this.destroy)).subscribe({
    next: value => {
     if (unreadRequestId !== this.unreadRequestId) return;
     this.unreadRequest = undefined;
     const count = Number(value.count);
     this.unread = Number.isSafeInteger(count) && count >= 0 ? count : null;
    },
    error: () => {
     if (unreadRequestId !== this.unreadRequestId) return;
     this.unreadRequest = undefined;
     this.unread = null;
    },
   });
 }

 read(item: Notice): void {
  if (this.saving || this.loading || item.readAt) return;
  this.saving = true;
  this.error = '';

  this.http.post<Notice>(`${this.url}/${item.id}/read`, {})
   .pipe(takeUntilDestroyed(this.destroy)).subscribe({
    next: () => {
     this.saving = false;
     this.load(this.page);
     this.counter.refresh();
    },
    error: error => {
     this.saving = false;
     this.error = apiErrorMessage(error, 'علامت‌گذاری اعلان انجام نشد.');
    },
   });
 }

 readAll(): void {
  if (this.saving || this.loading || this.unread === 0) return;
  this.saving = true;
  this.error = '';

  this.http.post<{ updated: number }>(`${this.url}/read-all`, {})
   .pipe(takeUntilDestroyed(this.destroy)).subscribe({
    next: () => {
     this.saving = false;
     this.load(this.page);
     this.counter.refresh();
    },
    error: error => {
     this.saving = false;
     this.error = apiErrorMessage(error, 'خواندن همهٔ اعلان‌ها انجام نشد.');
    },
   });
 }

 dismissError(): void { this.error = ''; }

 formatNumber(value: number): string { return formatFaNumber(value); }

 typeLabel(type: string): string {
  const labels: Record<string, string> = {
   LOAN_DUE: 'سررسید امانت',
   LOAN_DUE_REMINDER: 'یادآوری سررسید امانت',
   LOAN_OVERDUE: 'دیرکرد امانت',
   RESERVATION_READY: 'آماده‌بودن رزرو',
   RESERVATION_AVAILABLE: 'آماده‌بودن رزرو',
   FINE_CREATED: 'ثبت جریمه',
   PAYMENT_RECEIVED: 'ثبت پرداخت',
   SYSTEM: 'اعلان سامانه',
  };
  return labels[type] ?? 'اعلان عمومی';
 }

 formatDateTime(value: string): string {
  if (!value) return 'تاریخ نامشخص';
  if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) return value.replace('T', ' ');
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'تاریخ نامعتبر';
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
   dateStyle: 'medium',
   timeStyle: 'short',
   timeZone: 'Asia/Tehran',
  }).format(date);
 }

}
