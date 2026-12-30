import { HttpClient, HttpParams } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { normalizePersianSearch } from '../../core/util/persian-text.util';
import { isValidIsbn, normalizeIsbn } from '../../core/util/isbn.util';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { KeyboardWedgeScannerDirective } from '../../shared/directive/keyboard-wedge-scanner.directive';
import { InputDeviceService } from '../../core/service/input-device.service';
import type { InputDeviceRuntimeProfile, InputFormPolicy } from '../../core/model/input-device.model';
interface SearchResult { books: { id:number; title:string|null; author:string|null }[]; people: { id:number; firstName:string|null; lastName:string|null }[]; }
interface LoanHit { id:number; bookTitle:string; personFirstName:string; personLastName:string; status:string; dueDate:string; }
@Component({selector:'app-staff-search',imports:[FormsModule,RouterLink,KeyboardWedgeScannerDirective],changeDetection:ChangeDetectionStrategy.Eager,template:`
<main class="page" dir="rtl"><h1>جست‌وجوی کارکنان</h1><form (ngSubmit)="search()"><label for="staff-query">عنوان، نویسنده، شابک، نام یا کد ملی</label><div class="row"><input id="staff-query" name="q" [(ngModel)]="query" autocomplete="off" [appKeyboardWedgeScanner]="scannerAllowed ? keyboardWedgeProfile : false" (scanDetected)="onScan($event)" (scanRejected)="scanMessage=$event"><button [disabled]="loading">جست‌وجو</button></div></form>
@if(scanMessage){<p role="alert">{{scanMessage}}</p>}
@if(inputPolicy && !scannerAllowed){<p class="muted">اسکنر صفحه‌کلید برای جست‌وجوی سراسری غیرفعال است؛ عبارت را دستی وارد کنید.</p>}
@if(loading){<p role="status">در حال جست‌وجو…</p>}@else if(error){<p role="alert">{{error}}</p><button type="button" (click)="search()">تلاش دوباره</button>}@else if(result){<section><h2>کتاب‌ها</h2>@if(!result.books.length){<p>کتابی یافت نشد.</p>}@for(book of result.books;track book.id){<p>{{book.title}} · {{book.author}} · {{book.id}} <a [routerLink]="['/book',book.id,'items']">نسخه‌ها</a></p>}</section><section><h2>اعضا</h2>@if(!result.people.length){<p>عضوی یافت نشد.</p>}@for(person of result.people;track person.id){<p>{{person.firstName}} {{person.lastName}} · شناسه {{person.id}}</p>}</section>@if(loansError){<p role="alert">{{loansError}}</p>}@else if(loans){<section><h2>امانت‌ها</h2>@if(!loans.length){<p>امانت مرتبطی یافت نشد.</p>}@for(loan of loans;track loan.id){<p><bdi>{{loan.bookTitle}}</bdi> · <bdi>{{loan.personFirstName}} {{loan.personLastName}}</bdi> · {{loan.status}} · سررسید {{loan.dueDate}}</p>}</section>}}</main>`,styles:[`.page{max-width:960px;margin:auto;padding:1.5rem 1rem}.row{display:flex;gap:.5rem;flex-wrap:wrap}label{display:block}input{padding:.6rem;min-height:44px;border:1px solid var(--app-light-border-color-stronger);border-radius:6px}button{min-height:44px;padding:.5rem 1rem;background:var(--app-brand-primary);color:var(--app-on-brand);border:0;border-radius:6px}section{padding:1rem;margin-block:1rem;border:1px solid var(--app-light-border-color);border-radius:10px}`]})
export class SearchComponent implements OnInit {
 private readonly http=inject(HttpClient);private readonly destroy=inject(DestroyRef);private readonly route=inject(ActivatedRoute);private readonly router=inject(Router);
 private readonly inputDevices = inject(InputDeviceService);
 inputPolicy: InputFormPolicy | null = null;

 get keyboardWedgeProfile(): InputDeviceRuntimeProfile | null {
  return this.inputPolicy?.deviceProfiles?.find(profile => profile.typeKey === 'KEYBOARD_WEDGE') ?? null;
 }
 get scannerAllowed(): boolean {
  const policy = this.inputPolicy;
  return !policy || policy.allowedSources.includes('KEYBOARD_WEDGE') || this.keyboardWedgeProfile !== null;
 }
 query='';loading=false;error='';result:SearchResult|null=null;scanMessage='';loans:LoanHit[]|null=null;loansError='';
 /** آخرین عبارتی که واقعاً اجرا یا در URL اعمال شده تا حلقهٔ دوباره‌خوانی `q` بسته بماند. */
 private lastAppliedQ='';
 /** Monotonic request token: a newer search invalidates every older response. */
 private searchRequestId = 0;

 /**
  * `q` را از URL می‌خواند: ورود مستقیم با `/search?q=…` (مثلاً از کادر هدر)
  * بلافاصله جست‌وجو و عبارت در فرم نمایش داده می‌شود.
  */
 ngOnInit():void{
  this.inputDevices.effectivePolicy('global-search')
   .pipe(takeUntilDestroyed(this.destroy))
   .subscribe({
    next: policy => { this.inputPolicy = policy; },
    error: () => { this.inputPolicy = null; },
   });
  this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroy)).subscribe(params=>{
   const q=params.get('q')??'';
   this.query=q;
   if(!q){
    this.lastAppliedQ='';
    this.searchRequestId++;
    this.loading=false;
    this.result=null;
    this.loans=null;
    this.loansError='';
    return;
   }
   if(q!==this.lastAppliedQ){
    this.lastAppliedQ=q;
    this.runSearch(q);
   }
  });
 }

 onScan(code:string):void{this.query=code;this.scanMessage='';this.search();}
 search():void{
  const q=normalizePersianSearch(this.query);
  this.query=q;
  this.error='';
  if(!q){
   this.lastAppliedQ='';
   this.searchRequestId++;
   this.loading=false;
   this.result=null;
   this.loans=null;
   this.loansError='';
   this.error='عبارت جست‌وجو را وارد کنید.';
   void this.router.navigate(['/search'],{replaceUrl:true});
   return;
  }
  // URL and result state stay in sync; same-term retries deliberately create a new request.
  if(q!==this.lastAppliedQ){
   this.lastAppliedQ=q;
   void this.router.navigate(['/search'],{queryParams:{q},replaceUrl:true});
  }
  this.runSearch(q);
 }

 private runSearch(q:string):void{
  const requestId=++this.searchRequestId;
  this.loading=true;
  this.error='';
  this.result=null;
  this.loans=null;
  this.loansError='';
  this.http.get<SearchResult>(`${environment.apiUrl}/search`,{params:new HttpParams().set('q',q).set('size',10)}).pipe(takeUntilDestroyed(this.destroy)).subscribe({
   next:value=>{
    if(requestId!==this.searchRequestId)return;
    this.result=value;
    this.loading=false;
   },
   error:error=>{
    if(requestId!==this.searchRequestId)return;
    this.loading=false;
    this.error=apiErrorMessage(error,'جست‌وجو انجام نشد.');
   },
  });
  // Row 19: loans are not part of /api/search; look them up directly by
  // national id (10 digits) or by a valid ISBN, without failing the main search.
  const loanParams = /^\d{10}$/.test(q)
    ? new HttpParams().set('personNationalId', q).set('page', 0).set('size', 10).set('sort', 'id,desc')
    : isValidIsbn(normalizeIsbn(q))
      ? new HttpParams().set('bookIsbn', normalizeIsbn(q)).set('page', 0).set('size', 10).set('sort', 'id,desc')
      : null;
  if (loanParams) {
    this.http.get<{content:LoanHit[]}>(`${environment.apiUrl}/loan`, { params: loanParams }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: value => {
       if(requestId===this.searchRequestId)this.loans=value.content??[];
      },
      error: () => {
       if(requestId===this.searchRequestId)this.loansError='جست‌وجوی امانت انجام نشد.';
      },
    });
  }
 }
}
