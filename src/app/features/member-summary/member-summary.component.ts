import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { parseIsoDate } from '../../core/util/date.util';
import { formatFaNumber } from '../../core/util/persian-text.util';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { EmptyStateComponent } from '../../shared/component/empty-state/empty-state.component';
import { LoadingStateComponent } from '../../shared/component/loading-state/loading-state.component';
import { BreadcrumbItem, BreadcrumbsComponent } from '../../shared/component/breadcrumbs/breadcrumbs.component';
interface Summary {person:{id:number;firstName:string;lastName:string;active:boolean;membershipType:string|null};activeLoans:number;overdueLoans:number;activeReservations:number;outstandingFineAmount:number;blocked:boolean;recentLoans:{id:number;bookTitle:string;status:string;dueDate:string|null;renewalCount?:number|null;lastRenewedAt?:string|null}[];outstandingFines:{id:number;reason:string|null;outstandingAmount:number;currency:string;status:string}[];}
@Component({selector:'app-member-summary',imports:[RouterLink,InlineAlertComponent,EmptyStateComponent,LoadingStateComponent,BreadcrumbsComponent],changeDetection:ChangeDetectionStrategy.Eager,templateUrl:'./member-summary.component.html',styleUrl:'../admin/admin-page.css'})
export class MemberSummaryComponent implements OnInit {
 readonly breadcrumbItems: BreadcrumbItem[] = [
  { label: 'اعضا', url: '/person' },
  { label: 'خلاصه عضو' },
 ];
 private readonly route=inject(ActivatedRoute);private readonly http=inject(HttpClient);private readonly destroy=inject(DestroyRef);private request?:Subscription;id=0;summary:Summary|null=null;loading=false;error='';
 ngOnInit():void{this.route.paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe(params=>{const id=Number(params.get('id'));this.id=Number.isSafeInteger(id)&&id>0?id:0;this.load();});}
  load(): void {
    this.request?.unsubscribe();
    this.summary = null;
    this.error = '';
    if (!this.id) {
      this.loading = false;
      this.error = 'شناسه عضو معتبر نیست.';
      return;
    }

    this.loading = true;
    this.request = this.http.get<Summary>(`${environment.apiUrl}/persons/${this.id}/summary`)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: value => {
          this.summary = value;
          this.loading = false;
        },
        error: error => {
          this.loading = false;
          this.error = apiErrorMessage(error, 'خلاصه عضو دریافت نشد.');
        },
      });
  }

  formatNumber(value: number | null | undefined): string {
    return formatFaNumber(value ?? 0);
  }

  loanStatusLabel(status: string): string {
    switch (status) {
      case 'ON_LOAN': return 'در امانت';
      case 'OVERDUE': return 'دارای دیرکرد';
      case 'RETURNED': return 'بازگشته';
      case 'LOST': return 'گم‌شده';
      case 'DAMAGED': return 'تحویل‌شده با آسیب';
      case 'CLAIMED_RETURNED': return 'ادعای بازگشت؛ نیازمند بررسی';
      default: return 'وضعیت نامشخص';
    }
  }

  fineStatusLabel(status: string): string {
    switch (status) {
      case 'OUTSTANDING': return 'پرداخت‌نشده';
      case 'PARTIALLY_PAID': return 'پرداخت ناقص';
      case 'PAID': return 'تسویه‌شده';
      case 'WAIVED': return 'بخشوده‌شده';
      default: return 'وضعیت نامشخص';
    }
  }

  dateLabel(value: string | null | undefined): string {
    if (!value) return 'نامشخص';
    const date = parseIsoDate(value);
    if (!date) return 'تاریخ نامعتبر';
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: 'UTC',
    }).format(date);
  }

  dateTimeLabel(value: string | null | undefined): string {
    if (!value) return 'ثبت نشده';
    if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) return value.replace('T', ' ');
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return value;
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Tehran',
    }).format(date);
  }
}
