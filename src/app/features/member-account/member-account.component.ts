import { ChangeDetectionStrategy, Component, OnInit, inject, signal, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ConfirmationService } from '../../shared/service/confirmation.service';
import { Subscription } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../core/service/auth.service';
import { MemberAccountService } from '../../core/service/member-account.service';
import { MemberFine, MemberLoan, MemberProfile, MemberReservation } from '../../core/model/public-catalog.model';
import { NotificationPreferenceService, NotificationPreferences } from '../../core/service/notification-preference.service';

@Component({selector:'app-member-account',imports:[FormsModule,RouterLink],template:`
  <header class="account-header"><a routerLink="/" class="brand"><span>ک</span>کتابخانه</a><nav aria-label="ناوبری حساب"><a routerLink="/messages">پیام‌ها</a><a routerLink="/notifications">اعلان‌ها</a><a routerLink="/catalog">فهرست کتاب‌ها</a><button type="button" (click)="logout()">خروج</button></nav></header>
  <main class="account-page"><p class="eyebrow">حساب عضو</p><h1>سلام، {{profile()?.firstName||'عضو کتابخانه'}}</h1><p class="lead">وضعیت امانت‌ها و رزروهای کتابخانه را از اینجا پیگیری کنید.</p>
    @if(message()){<p class="notice" role="status">{{message()}}</p>}@if(error()){<p class="error" role="alert">{{error()}}</p>}
    <section class="panel profile" aria-labelledby="profile-title"><div><h2 id="profile-title">اطلاعات عضویت</h2>@if(profile()){<p>{{profile()!.firstName}} {{profile()!.lastName}} · {{profile()!.email}}</p><p class="muted">وضعیت: {{profile()!.active?'فعال':'غیرفعال'}} · عضویت {{profile()!.membershipType||'استاندارد'}}</p>@if(profile()!.membershipPlanName){<p class="muted">طرح: {{profile()!.membershipPlanName}} · مدت امانت: {{profile()!.loanDays}} روز · سقف امانت: {{profile()!.maxLoans}} · تمدید: {{profile()!.maxRenewals}} · رزرو: {{profile()!.maxReservations}} · جریمه روزانه: {{formatFineAmount(profile()!.finePerDay || 0)}} ریال</p>}@else{<p class="muted">طرح اختصاصی ندارید؛ قواعد پیش‌فرض کتابخانه اعمال می‌شود.</p>}}</div><form (ngSubmit)="savePhone()"><label for="phone">شمارهٔ همراه</label><div><input id="phone" name="phone" [(ngModel)]="phoneDraft" type="tel" autocomplete="tel" maxlength="30" dir="ltr"><button [disabled]="saving()">{{ saving() ? 'در حال ذخیره…' : 'ذخیره' }}</button></div></form></section>
    <section class="panel" aria-labelledby="notification-preferences-title">
    <div class="section-title"><h2 id="notification-preferences-title">ترجیحات اعلان</h2>
      <button class="action" type="button" [disabled]="preferencesLoading" (click)="loadNotificationPreferences()">بازخوانی</button>
    </div>
    <p class="muted">این گزینه‌ها ترجیحات حساب شما را ذخیره می‌کنند. فعال‌بودن ایمیل، پیامک یا Push به‌تنهایی به معنی پیکربندی یا ارسال واقعی آن کانال نیست.</p>
    @if (preferencesLoading) { <p role="status">در حال دریافت ترجیحات…</p> }
    @if (preferencesError) { <p class="error" role="alert">{{ preferencesError }}</p> }
    @if (preferencesMessage) { <p class="notice" role="status">{{ preferencesMessage }}</p> }
    <form (ngSubmit)="saveNotificationPreferences()">
      <div class="preference-options">
        <label><input type="checkbox" name="emailEnabled" [(ngModel)]="notificationPreferences.emailEnabled"> ایمیل</label>
        <label><input type="checkbox" name="smsEnabled" [(ngModel)]="notificationPreferences.smsEnabled"> پیامک</label>
        <label><input type="checkbox" name="pushEnabled" [(ngModel)]="notificationPreferences.pushEnabled"> اعلان Push</label>
      </div>
      <fieldset class="quiet-hours">
        <legend>ساعت سکوت (اختیاری)</legend>
        <label for="quietHoursStart">از
          <input id="quietHoursStart" name="quietHoursStart" type="time" [(ngModel)]="notificationPreferences.quietHoursStart">
        </label>
        <label for="quietHoursEnd">تا
          <input id="quietHoursEnd" name="quietHoursEnd" type="time" [(ngModel)]="notificationPreferences.quietHoursEnd">
        </label>
        <p class="muted">هر دو زمان را وارد کنید یا هر دو را خالی بگذارید.</p>
      </fieldset>
      <button class="action" type="submit" [disabled]="preferencesLoading || preferencesSaving">
        {{ preferencesSaving ? 'در حال ذخیره…' : 'ذخیرهٔ ترجیحات' }}
      </button>
    </form>
  </section>
  <section class="panel" aria-labelledby="loans-title"><div class="section-title"><h2 id="loans-title">امانت‌های من</h2>@if(!loading()&&!loanError()){<span>تعداد کل: {{loanTotal()}}</span>}</div>@if(loading()){<p role="status">در حال دریافت امانت‌ها…</p>}@else if(loanError()){<p class="error" role="alert">{{loanError()}}</p><button class="action" type="button" (click)="loadLoans(loanRequestPage())">تلاش دوباره</button>}@else if(!loans().length){<p class="muted">هنوز امانتی برای نمایش ندارید.</p>}@else{<div class="record-list">@for(loan of loans();track loan.id){<article class="record"><div><h3>{{loan.title}}</h3><p>{{loan.author}}</p></div><dl><div><dt>تاریخ امانت</dt><dd>{{loan.loanDate}}</dd></div><div><dt>موعد بازگشت</dt><dd>{{loan.dueDate}} @if(loan.status === 'ON_LOAN' || loan.status === 'OVERDUE'){<small> · {{dueLabel(loan.dueDate)}}</small>}</dd></div></dl><span class="status" [class.overdue]="loan.status==='OVERDUE'" [class.unresolved]="loan.status==='LOST' || loan.status==='CLAIMED_RETURNED' || loan.status==='DAMAGED'">{{loanStatusLabel(loan.status)}}</span>@if(loan.status==='ON_LOAN' || loan.status==='OVERDUE'){<button class="action" type="button" [disabled]="renewingId() !== null" (click)="renew(loan)">{{renewingId()===loan.id?'در حال تمدید…':'تمدید'}}</button>}</article>}</div>@if(loanPages()>1){<nav class="loan-pagination" aria-label="صفحه‌بندی امانت‌ها"><button type="button" class="action" [disabled]="loanPage()===0" [attr.aria-label]="loanPage()===0 ? 'صفحهٔ قبلی (در اولین صفحه)' : 'صفحهٔ قبلی'" (click)="loadLoans(loanPage()-1)">صفحهٔ قبلی</button><span aria-live="polite">صفحهٔ {{loanPage()+1}} از {{loanPages()}}</span><button type="button" class="action" [disabled]="loanPage()+1>=loanPages()" [attr.aria-label]="loanPage()+1>=loanPages() ? 'صفحهٔ بعدی (در آخرین صفحه)' : 'صفحهٔ بعدی'" (click)="loadLoans(loanPage()+1)">صفحهٔ بعدی</button></nav>}}</section>
    <section class="panel" aria-labelledby="fines-title">
      <div class="section-title"><h2 id="fines-title">جریمه‌ها و ماندهٔ بدهی</h2>
        <span>ماندهٔ قابل وصول: {{ formatFineAmount(totalOutstandingFines()) }} ریال</span>
      </div>
      <p class="muted">مبلغ بخشوده‌شده بدهی قابل وصول محسوب نمی‌شود. پرداخت آنلاین از این حساب در دسترس نیست.</p>
      @if (finesLoading()) { <p role="status">در حال دریافت جریمه‌ها…</p> }
      @else if (finesError()) {
        <p class="error" role="alert">{{ finesError() }}</p>
        <button class="action" type="button" (click)="loadFines()">تلاش دوباره</button>
      }
      @else if (!fines().length) { <p class="muted">جریمه‌ای برای حساب شما ثبت نشده است.</p> }
      @else {
        <div class="record-list">
          @for (fine of fines(); track fine.id) {
            <article class="record fine-record">
              <div>
                <h3>جریمهٔ شمارهٔ {{ fine.id }}</h3>
                <p>{{ fine.reason }} · {{ fine.createdAt }}</p>
                @if (fine.note) { <p>{{ fine.note }}</p> }
              </div>
              <dl>
                <div><dt>مبلغ</dt><dd>{{ formatFineAmount(fine.amount) }} {{ fine.currency }}</dd></div>
                <div><dt>پرداخت‌شده</dt><dd>{{ formatFineAmount(fine.paidAmount) }} {{ fine.currency }}</dd></div>
                <div><dt>ماندهٔ قابل وصول</dt><dd>{{ formatFineAmount(fine.outstandingAmount) }} {{ fine.currency }}</dd></div>
                @if (fine.waivedAmount > 0) { <div><dt>بخشوده‌شده</dt><dd>{{ formatFineAmount(fine.waivedAmount) }} {{ fine.currency }}</dd></div> }
              </dl>
              <span class="status">{{ fineStatusLabel(fine.status) }}</span>
              @if (fine.waivedReason) { <p class="muted">دلیل بخشودگی: {{ fine.waivedReason }}</p> }
            </article>
          }
        </div>
      }
    </section>
    <section class="panel" aria-labelledby="reservations-title"><p class="muted">حداکثر ۵۰ رزرو اخیر نمایش داده می‌شود.</p><div class="section-title"><h2 id="reservations-title">رزروهای من</h2>@if(!reservationsLoading()&&!reservationsError()){<span>{{reservations().length}} مورد اخیر</span>}</div>@if(reservationsLoading()){<p role="status">در حال دریافت رزروها…</p>}@else if(reservationsError()){<p class="error" role="alert">{{reservationsError()}}</p><button class="action" type="button" (click)="loadReservations()">تلاش دوباره</button>}@else if(!reservations().length){<p class="muted">رزروی ندارید. از فهرست کتاب‌ها عنوان دلخواهتان را پیدا کنید.</p><a class="action" routerLink="/catalog">مرور کتاب‌ها</a>}@else{<div class="record-list">@for(item of reservations();track item.id){<article class="record"><div><h3><a [routerLink]="['/books',item.bookId]">{{item.title}}</a></h3><p>{{item.author}}</p>@if(item.status==='ACTIVE'){<p class="muted">نوبت صف: {{item.queuePosition ?? 'در حال محاسبه'}} · محل تحویل: {{item.pickupLocation || 'تعیین نشده'}}</p>@if(item.pickupExpiryDate){<p class="muted">مهلت دریافت: {{item.pickupExpiryDate}}</p>}}@if(item.workTitle || (item.workId ?? null) !== null){<p>اثر: {{item.workTitle || 'بدون عنوان'}} @if((item.workId ?? null) !== null){ · شناسه {{item.workId}} }</p>}</div><span class="status">{{item.status==='ACTIVE'?'در انتظار':item.status==='FULFILLED'?'تکمیل‌شده':item.status==='CANCELLED'?'لغوشده':'منقضی'}}</span>@if(item.status==='ACTIVE'){<button class="cancel" type="button" [disabled]="reservationBusy()" (click)="cancel(item)">{{ reservationBusy() ? 'در حال لغو…' : 'لغو رزرو' }}</button>}</article>}</div>}</section>
  </main>
`,styles:[`:host{display:block;min-height:100vh;background:var(--app-page-bg);color:var(--app-brand-text)}.account-header{height:68px;background:var(--app-surface);border-bottom:1px solid var(--app-light-border-color);padding:0 max(16px,calc((100vw - 1120px)/2));display:flex;align-items:center;justify-content:space-between}.brand{display:flex;align-items:center;gap:9px;color:var(--app-brand-text);text-decoration:none;font-weight:800;font-size:1.15rem}.brand span{display:grid;place-items:center;width:36px;height:36px;border-radius:11px;background:var(--app-brand-primary);color:var(--app-on-brand)}.account-header nav{display:flex;align-items:center;gap:18px}.account-header nav a{color:var(--app-brand-link);text-decoration:none;font-weight:700}.account-header nav button{background:none;border:0;color:var(--app-danger-text);font:inherit;cursor:pointer}.account-page{width:min(1050px,calc(100% - 36px));margin:auto;padding:36px 0 70px}.eyebrow{color:var(--app-brand-link);font-weight:bold;margin:0 0 4px}.account-page h1{font-size:clamp(1.9rem,4vw,2.8rem);margin:0}.lead,.muted{color:var(--app-text-muted);line-height:1.8}.panel{background:var(--app-surface);border:1px solid var(--app-light-border-color);border-radius:16px;padding:22px;margin-top:18px}.panel h2{font-size:1.2rem;margin:0}.profile{display:grid;grid-template-columns:1fr minmax(240px,.65fr);gap:20px;align-items:center}.profile p{margin:8px 0;color:var(--app-brand-text)}.profile form label{display:block;margin-bottom:7px;font-weight:650}.profile form>div{display:flex;gap:8px}.profile input{min-width:0;flex:1;height:43px;border:1px solid var(--app-light-border-color);border-radius:9px;padding:0 10px;font:inherit}.profile button,.cancel,.action{border:0;border-radius:9px;background:var(--app-brand-primary);color:var(--app-on-brand);padding:10px 16px;font:inherit;font-weight:700;cursor:pointer}.section-title{display:flex;align-items:center;justify-content:space-between}.section-title>span{color:var(--app-text-muted)}.record-list{display:grid;gap:10px;margin-top:15px}.fine-record{grid-template-columns:1fr 1.5fr auto}.fine-record dl{flex-wrap:wrap}.fine-record dl div{min-width:110px}.record{display:grid;grid-template-columns:1.4fr 1fr auto auto;gap:14px;align-items:center;padding:15px;border:1px solid var(--app-light-border-color);border-radius:12px}.record h3{font-size:1rem;margin:0 0 4px}.record h3 a{color:inherit;text-decoration:none}.record p{margin:0;color:var(--app-text-muted)}.record dl{display:flex;gap:14px;margin:0}.record dl div{min-width:0}.record dt{color:var(--app-text-muted);font-size:.78rem}.record dd{margin:3px 0 0}.status{background:var(--app-success-bg);color:var(--app-brand-text);padding:6px 10px;border-radius:99px;font-size:.82rem;white-space:nowrap}.status.overdue{background:var(--app-danger-bg);color:var(--app-danger-text)}.cancel{background:var(--app-danger-bg);color:var(--app-danger-text)}.action{display:inline-block;text-decoration:none}.loan-pagination{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:16px}.loan-pagination button:disabled{opacity:.55;cursor:not-allowed}.notice,.error{padding:12px 15px;border-radius:10px}.notice{background:var(--app-success-bg);color:var(--app-success-text)}.error{background:var(--app-danger-bg);color:var(--app-danger-text)} :host-context([data-theme='dark']){background:var(--app-dark-bg-primary);color:var(--app-dark-text-primary)}:host-context([data-theme='dark']) .account-header,:host-context([data-theme='dark']) .panel{background:var(--app-dark-bg-secondary);color:var(--app-dark-text-primary);border-color:var(--app-dark-border-color)}:host-context([data-theme='dark']) .record{border-color:var(--app-dark-border-color)}:host-context([data-theme='dark']) :is(.lead,.muted,.record p,.record dt,.profile p,.section-title>span){color:var(--app-dark-text-secondary)}:host-context([data-theme='dark']) :is(.brand,.account-header nav a){color:var(--app-dark-text-primary)}:host-context([data-theme='dark']) .profile input{background:var(--app-dark-bg-tertiary);color:var(--app-dark-text-primary);border-color:var(--app-dark-border-color-stronger)}.preference-options{display:flex;flex-wrap:wrap;gap:14px;margin:12px 0}.preference-options label,.quiet-hours label{display:flex;align-items:center;gap:8px}.quiet-hours{border:1px solid var(--app-light-border-color);border-radius:10px;padding:12px;margin:12px 0;display:flex;gap:16px;flex-wrap:wrap}.quiet-hours input{height:40px;border:1px solid var(--app-light-border-color);border-radius:8px;padding:5px}:host-context([data-theme='dark']) .quiet-hours{border-color:var(--app-dark-border-color)}:host-context([data-theme='dark']) .quiet-hours input{background:var(--app-dark-bg-tertiary);color:var(--app-dark-text-primary);border-color:var(--app-dark-border-color-stronger)}@media(max-width:760px){.profile{grid-template-columns:1fr}.record{grid-template-columns:1fr auto;gap:10px}.record dl{grid-column:1/-1}.record .status,.record .cancel{grid-row:1;grid-column:2}.record .cancel{grid-row:2}.account-page{padding-top:26px}.panel{padding:16px}}`],changeDetection:ChangeDetectionStrategy.OnPush})
export class MemberAccountComponent implements OnInit {
  private reservationsRequest?:Subscription;private readonly destroy=inject(DestroyRef);private readonly confirm=inject(ConfirmationService);private readonly service=inject(MemberAccountService);private readonly notificationPreferenceService=inject(NotificationPreferenceService);private readonly auth=inject(AuthService);private readonly router=inject(Router);private readonly route=inject(ActivatedRoute);
  readonly reservationsLoading=signal(false);readonly reservationsError=signal<string|null>(null);readonly reservationBusy=signal(false);readonly renewingId=signal<number|null>(null);readonly profile=signal<MemberProfile|null>(null);readonly loans=signal<MemberLoan[]>([]);readonly reservations=signal<MemberReservation[]>([]);readonly fines=signal<MemberFine[]>([]);readonly finesLoading=signal(false);readonly finesError=signal<string|null>(null);readonly loading=signal(false);readonly saving=signal(false);readonly loanPage=signal(0);readonly loanRequestPage=signal(0);readonly loanPages=signal(0);readonly loanTotal=signal(0);readonly loanError=signal<string|null>(null);readonly error=signal<string|null>(null);readonly message=signal<string|null>(null);phoneDraft='';notificationPreferences:NotificationPreferences={emailEnabled:true,smsEnabled:false,pushEnabled:false,quietHoursStart:null,quietHoursEnd:null};preferencesLoading=false;preferencesSaving=false;preferencesError='';preferencesMessage='';
  ngOnInit():void{this.service.profile().pipe(takeUntilDestroyed(this.destroy)).subscribe({next:value=>{this.profile.set(value);this.phoneDraft=value.phone??'';},error:()=>this.error.set('اطلاعات حساب دریافت نشد.')});this.loadLoans(0);this.loadReservations();this.loadFines();this.loadNotificationPreferences();const bookId=Number(this.route.snapshot.queryParamMap.get('reserve'));if(Number.isSafeInteger(bookId)&&bookId>0){this.reserve(bookId);void this.router.navigate(['/account'],{replaceUrl:true});}}
  loadLoans(page:number):void{if(this.loading())return;if(!Number.isInteger(page)||page<0||(this.loanPages()>0&&page>=this.loanPages()))return;this.loading.set(true);this.loanRequestPage.set(page);this.loanError.set(null);this.service.loans(page).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:value=>{this.loans.set(value.content);this.loanPage.set(value.number);this.loanPages.set(value.totalPages);this.loanTotal.set(value.totalElements);this.loading.set(false);},error:()=>{this.loading.set(false);this.loanError.set('فهرست امانت‌ها دریافت نشد. لطفاً دوباره تلاش کنید.');}});}
  renew(loan:MemberLoan):void{if(this.renewingId() !== null)return;this.renewingId.set(loan.id);this.error.set(null);this.message.set(null);this.service.renewLoan(loan.id).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:value=>{this.renewingId.set(null);this.message.set(`امانت تمدید شد؛ سررسید: ${value.dueDate}`);this.loadLoans(this.loanPage());},error:(error:unknown)=>{this.renewingId.set(null);this.error.set(apiErrorMessage(error,'تمدید امانت انجام نشد.'));this.loadLoans(this.loanPage());}});}
  savePhone():void{if(this.saving())return;this.saving.set(true);this.error.set(null);this.service.updatePhone(this.phoneDraft.trim()).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:value=>{this.profile.set(value);this.saving.set(false);this.message.set('شمارهٔ همراه ذخیره شد.');},error:()=>{this.saving.set(false);this.error.set('ذخیرهٔ شماره انجام نشد.');}});}
  reserve(bookId:number):void{if(this.reservationBusy())return;this.reservationBusy.set(true);this.error.set(null);this.service.reserve(bookId).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:()=>{this.reservationBusy.set(false);this.message.set('درخواست رزرو ثبت شد.');this.loadReservations();},error:(error:unknown)=>{this.reservationBusy.set(false);this.error.set(error instanceof HttpErrorResponse&&error.status===409?'برای این کتاب رزرو فعال دارید.':'ثبت رزرو ممکن نشد؛ پیش از تکرار، وضعیت رزروها را بازخوانی کنید.');this.loadReservations();}});}
  async cancel(item:MemberReservation):Promise<void>{if(this.reservationBusy())return;this.reservationBusy.set(true);const accepted=await this.confirm.confirm({title:'لغو رزرو',message:`رزرو «${item.title}» لغو شود؟`,confirmLabel:'لغو رزرو'});if(!accepted||this.destroy.destroyed){this.reservationBusy.set(false);return;}this.error.set(null);this.service.cancelReservation(item.id).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:()=>{this.reservationBusy.set(false);this.message.set('رزرو لغو شد.');this.loadReservations();},error:()=>{this.reservationBusy.set(false);this.error.set('نتیجهٔ لغو مشخص نیست؛ پیش از تکرار فهرست را بررسی کنید.');this.loadReservations();}});}
  loanStatusLabel(status: MemberLoan['status']): string {
    switch (status) {
      case 'ON_LOAN': return 'در امانت';
      case 'OVERDUE': return 'دیرکرد';
      case 'RETURNED': return 'بازگشته';
      case 'LOST': return 'گم‌شده؛ تحویل نسخه ثبت نشده';
      case 'DAMAGED': return 'تحویل‌شده با آسیب';
      case 'CLAIMED_RETURNED': return 'ادعای بازگشت؛ نیازمند بررسی';
    }
  }

  dueLabel(value:string):string{const date=/^(\d{4})-(\d{2})-(\d{2})/.exec(value);if(!date)return 'سررسید نامشخص';const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const part=(key:string)=>Number(parts.find(item=>item.type===key)?.value);const today=Date.UTC(part('year'),part('month')-1,part('day'));const due=Date.UTC(Number(date[1]),Number(date[2])-1,Number(date[3]));const days=Math.round((due-today)/86400000);return days<0?`${Math.abs(days)} روز از سررسید گذشته`:days===0?'امروز سررسید است':`${days} روز تا سررسید`;}
  loadFines():void {
    if(this.finesLoading())return;
    this.finesLoading.set(true);this.finesError.set(null);
    this.service.fines().pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next:value=>{this.fines.set(value);this.finesLoading.set(false);},
      error:error=>{this.finesLoading.set(false);this.finesError.set(apiErrorMessage(error,'فهرست جریمه‌ها دریافت نشد.'));}
    });
  }
  totalOutstandingFines():number {
    return this.fines().reduce((total,fine)=>total+(fine.outstandingAmount||0),0);
  }
  formatFineAmount(value:number):string {
    return new Intl.NumberFormat('fa-IR',{maximumFractionDigits:0}).format(value||0);
  }
  fineStatusLabel(status:MemberFine['status']):string {
    switch(status){
      case 'OUTSTANDING':return 'پرداخت‌نشده';
      case 'PARTIALLY_PAID':return 'پرداخت جزئی';
      case 'PAID':return 'تسویه‌شده';
      case 'WAIVED':return 'بخشوده‌شده';
    }
  }
  loadNotificationPreferences():void {
    if(this.preferencesLoading)return;
    this.preferencesLoading=true;this.preferencesError='';
    this.notificationPreferenceService.getMine().pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next:value=>{this.notificationPreferences={...value};this.preferencesLoading=false;},
      error:error=>{this.preferencesLoading=false;this.preferencesError=apiErrorMessage(error,'ترجیحات اعلان دریافت نشد.');}
    });
  }
  saveNotificationPreferences():void {
    if(this.preferencesSaving||this.preferencesLoading)return;
    const start=this.notificationPreferences.quietHoursStart?.trim()||null;
    const end=this.notificationPreferences.quietHoursEnd?.trim()||null;
    if((start===null)!==(end===null)){
      this.preferencesError='برای ساعت سکوت، هر دو زمان «از» و «تا» را وارد کنید یا هر دو را خالی بگذارید.';
      return;
    }
    this.preferencesSaving=true;this.preferencesError='';this.preferencesMessage='';
    this.notificationPreferenceService.saveMine({...this.notificationPreferences,quietHoursStart:start,quietHoursEnd:end})
      .pipe(takeUntilDestroyed(this.destroy)).subscribe({
        next:value=>{this.notificationPreferences={...value};this.preferencesSaving=false;this.preferencesMessage='ترجیحات اعلان ذخیره شد.';},
        error:error=>{this.preferencesSaving=false;this.preferencesError=apiErrorMessage(error,'ذخیرهٔ ترجیحات اعلان انجام نشد.');}
      });
  }
  logout():void{this.auth.logout();void this.router.navigate(['/']);}
  loadReservations():void{this.reservationsRequest?.unsubscribe();this.reservationsLoading.set(true);this.reservationsError.set(null);this.reservationsRequest=this.service.reservations().pipe(takeUntilDestroyed(this.destroy)).subscribe({next:value=>{this.reservations.set(value);this.reservationsLoading.set(false);},error:()=>{this.reservationsLoading.set(false);this.reservationsError.set('فهرست رزروها دریافت نشد.');}});}
}
