import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { EmptyStateComponent } from '../../shared/component/empty-state/empty-state.component';
import { LoadingStateComponent } from '../../shared/component/loading-state/loading-state.component';
import { PaginationComponent } from '../../shared/component/pagination/pagination.component';

interface ReportOption { key: string; label: string; }
@Component({ selector: 'app-reports', imports: [InlineAlertComponent, EmptyStateComponent, LoadingStateComponent, PaginationComponent], changeDetection: ChangeDetectionStrategy.Eager, template: `
<main class="page" dir="rtl"><h1>گزارش‌های کتابخانه</h1><p>گزارش‌ها بر اساس دادهٔ فعلی سرور هستند. گزارش‌های فهرستی ممکن است محدودیت تعداد داشته باشند.</p>
<nav class="row" aria-label="انتخاب گزارش">@for(option of options;track option.key){<button type="button" [disabled]="loading" (click)="load(option)">{{option.label}}</button>}</nav>
@if(loading){<app-loading-state message="در حال دریافت گزارش…" />}@if(error){<app-inline-alert kind="error" title="دریافت گزارش ناموفق بود" [message]="error" actionLabel="تلاش دوباره" [dismissible]="true" (actionRequested)="retry()" (dismissed)="error = ''" />}
@if(selected && !loading && !error){<section class="panel"><h2>{{selected.label}}</h2>
@if(selected.key==='fines-summary'){<p role="note">ماندهٔ این گزارش جمع حسابی تمام وضعیت‌ها، از جمله بخشوده است و الزاماً بدهی قابل وصول نیست.</p>}@if(selected.key==='never-borrowed'){<p role="note">سرور حداکثر ۵۰۰ عنوان بازمی‌گرداند.</p>}@if(selected.key==='fines/outstanding'){<p role="note">فهرست پرداخت‌نشده و پرداخت ناقص به‌صورت یک صفحهٔ مرتب‌شده و یکپارچه از سرور دریافت می‌شود؛ تعداد کل و تعداد صفحه‌ها از پاسخ صفحه‌بندی‌شده می‌آیند.</p>}@if(!rows.length){<app-empty-state title="داده‌ای برای نمایش وجود ندارد" message="برای این گزارش در بازه یا وضعیت فعلی رکوردی برنگشته است." symbol="▤" compact />}@for(row of rows;track $index){<article class="record">@for(field of row;track field.key){<p><strong>{{label(field.key)}}:</strong> {{field.value}}</p>}</article>}
@if(selected.key==='fines/outstanding' && totalPages>1){<nav class="row" aria-label="صفحه‌بندی جریمه‌های باز"><button type="button" [disabled]="page===0 || loading" (click)="load(selected,page-1)">قبلی</button><span>صفحه {{page+1}} از {{totalPages}} · کل {{total}}</span><button type="button" [disabled]="page+1>=totalPages || loading" (click)="load(selected,page+1)">بعدی</button></nav>}
@if(selected.key==='overdue' && totalPages>1){<nav class="row" aria-label="صفحه‌بندی دیرکرد"><button type="button" [disabled]="page===0 || loading" (click)="load(selected,page-1)">قبلی</button><span>صفحه {{page+1}} از {{totalPages}} · کل {{total}}</span><button type="button" [disabled]="page+1>=totalPages || loading" (click)="load(selected,page+1)">بعدی</button></nav>}
</section>}</main>`, styles: [`.page{max-width:1100px;margin:auto;padding:1.5rem 1rem 4rem}.row{display:flex;flex-wrap:wrap;gap:.6rem}.panel{background:var(--app-light-bg-secondary);color:var(--app-light-text-primary);border:1px solid var(--app-light-border-color);border-radius:12px;padding:1rem;margin-top:1rem}.record{border-block-start:1px solid var(--app-light-border-color);padding:.5rem}button{min-height:44px;padding:.5rem 1rem;background:var(--app-brand-primary);color:var(--app-on-brand);border:0;border-radius:6px}button:disabled{opacity:.55}`] })
export class ReportsComponent {
  private readonly http = inject(HttpClient); private readonly destroy = inject(DestroyRef);
  readonly options: ReportOption[] = [ {key:'summary',label:'خلاصه'}, {key:'circulation',label:'گردش امانت'}, {key:'overdue',label:'دیرکردها'}, {key:'fines/outstanding',label:'جریمه‌های باز'}, {key:'never-borrowed',label:'کتاب‌های امانت‌نگرفته'}, {key:'fines-summary',label:'خلاصهٔ جریمه‌ها'}, {key:'inventory-sessions',label:'جلسات انبارگردانی'} ];
  selected: ReportOption | null = null; rows: {key:string;value:string}[][] = []; loading = false; error = ''; page = 0; total = 0; totalPages = 0; readonly size = 50;
  retry(): void { if (this.selected) this.load(this.selected, this.page); }

  load(option: ReportOption | null, page = 0): void {
    if (this.loading || !option) return; this.selected = option; this.loading = true; this.error = ''; this.rows = []; this.page = page;
    const query = option.key === 'overdue' || option.key === 'fines/outstanding' ? `?page=${page}&size=${this.size}` : '';
    this.http.get<unknown>(`${environment.apiUrl}/reports/${option.key}${query}`).pipe(takeUntilDestroyed(this.destroy)).subscribe({ next: value => {
      this.loading = false; let data: unknown = value;
      if ((option.key === 'overdue' || option.key === 'fines/outstanding') && value && typeof value === 'object') {
        const result = value as {items?: unknown[];content?: unknown[];total?: number;totalElements?: number;totalPages?: number;number?: number};
        this.total = result.total ?? result.totalElements ?? 0;
        this.totalPages = result.totalPages ?? (this.total ? Math.ceil(this.total / this.size) : 0);
        data = result.items ?? result.content ?? [];
      } else {
        this.total = 0;
        this.totalPages = 0;
      }
      const records = Array.isArray(data) ? data : data && typeof data === 'object' ? [data] : [];
      this.rows = records.filter((row): row is Record<string, unknown> => !!row && typeof row === 'object' && !Array.isArray(row)).map(row => Object.entries(row).filter(([,v]) => v === null || ['string','number','boolean'].includes(typeof v)).map(([key,v]) => ({key,value:v === null ? '—' : String(v)})));
    }, error: error => { this.loading = false; this.error = apiErrorMessage(error, 'گزارش دریافت نشد.'); } });
  }
  label(key: string): string { const labels: Record<string,string> = { id:'شناسه', title:'عنوان', author:'نویسنده', name:'نام', status:'وضعیت', books:'کتاب‌ها', people:'اعضا', loansTotal:'کل امانت‌ها', loansActive:'امانت‌های فعال', loansOverdue:'دیرکردها', reservationsActive:'رزروهای فعال', finesOutstanding:'جریمه‌های باز', finesPartiallyPaid:'پرداخت ناقص', bookItems:'نسخه‌ها', generatedAt:'تاریخ گزارش', totalLoans:'کل امانت‌ها', onLoan:'در امانت', overdue:'دیرکرد', returned:'بازگشتی', activeReservations:'رزروهای فعال', loanDate:'تاریخ امانت', dueDate:'سررسید', personName:'نام عضو', amount:'مبلغ', outstandingAmount:'مانده', totalFineAmount:'کل جریمه‌ها', count:'تعداد', createdAt:'تاریخ ایجاد', locationCode:'محل' }; return labels[key] ?? key; }
}
