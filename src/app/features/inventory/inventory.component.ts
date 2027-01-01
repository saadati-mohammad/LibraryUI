import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { InputDeviceService } from '../../core/service/input-device.service';
import type { InputDeviceRuntimeProfile, InputFormPolicy } from '../../core/model/input-device.model';
import { isKeyboardWedgeAllowed, keyboardWedgeProfileFor } from '../../core/util/input-device-policy.util';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { ScannerInputComponent } from '../../shared/component/scanner-input/scanner-input.component';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { EmptyStateComponent } from '../../shared/component/empty-state/empty-state.component';
import { LoadingStateComponent } from '../../shared/component/loading-state/loading-state.component';
import { ConfirmationService } from '../../shared/service/confirmation.service';
import { PendingMutationKeyService } from '../../core/service/pending-mutation-key.service';
interface Session { id:number; name:string; locationCode:string|null; status:string; createdAt:string; closedAt:string|null; }
interface Scan { id:number; barcode:string; bookItemId:number|null; scannedAt:string; scannedBy?:string|null; expected?:boolean; }
interface SnapshotItem { bookItemId:number; barcode:string; expectedStatus:string; expectedLocationCode:string|null; }
interface ChangedItem { bookItemId:number; barcode:string; expectedStatus:string; currentStatus:string; expectedLocationCode:string|null; currentLocationCode:string|null; }
interface InventoryReport {
  session:Session; totalScans:number; foundItems:number; unknownBarcodes:number;
  expectedItems:number; foundExpectedItems:number; missingItems:SnapshotItem[];
  unexpectedItems:Scan[]; changedItems:ChangedItem[]; scans:Scan[];
}
@Component({selector:'app-inventory',imports:[FormsModule,ScannerInputComponent,InlineAlertComponent,EmptyStateComponent,LoadingStateComponent],changeDetection:ChangeDetectionStrategy.Eager,template:`
<main class="page" dir="rtl"><h1>انبارگردانی</h1><p>هر جلسه یک تصویر اولیه از نسخه‌های فعال محل نگه می‌دارد. گزارش، نسخه‌های پیدا‌شده، مفقود، خارج از فهرست، بارکدهای ناشناخته و تغییر وضعیت یا محل پس از شروع جلسه را جداگانه نشان می‌دهد.</p>
@if(error){<app-inline-alert kind="error" title="عملیات انبارگردانی ناموفق بود" [message]="error" [dismissible]="true" (dismissed)="error = ''" />}@if(message){<p role="status">{{message}}</p>}
<section class="panel"><h2>جلسهٔ جدید</h2><form (ngSubmit)="create()" class="row"><label>نام جلسه <input name="name" [(ngModel)]="name" maxlength="200" required></label><label>کد محل (اختیاری) <input name="location" [(ngModel)]="location" maxlength="120"></label><button [disabled]="saving">شروع جلسه</button></form></section>
<section class="panel"><h2>جلسه‌ها</h2><button type="button" [disabled]="loading || saving" (click)="load()">بازخوانی</button>@if(loading){<app-loading-state message="در حال دریافت جلسه‌ها…" size="small" align="start" />}@else if(!sessions.length && !error){<app-empty-state title="جلسه‌ای وجود ندارد" message="برای شروع کار، نام جلسه و در صورت نیاز کد محل را وارد کنید." symbol="▦" compact />}@for(session of sessions;track session.id){<article class="record"><h3>{{session.name}} · {{session.id}}</h3><p>{{session.status==='OPEN'?'باز':'بسته'}} · محل: {{session.locationCode || 'همه'}} · {{session.createdAt}}</p><div class="row"><button type="button" [disabled]="saving || reportLoading" (click)="show(session)">گزارش</button>@if(session.status==='OPEN'){<button type="button" [disabled]="saving || reportLoading" (click)="close(session)">بستن جلسه</button>}</div></article>}</section>
@if(selected;as session){<section class="panel"><h2>گزارش {{session.name}}</h2>@if(session.status==='OPEN'){<form class="row" (ngSubmit)="scan()"><app-scanner-input inputId="inventoryBarcode" name="barcode" label="بارکد نسخه" [(value)]="barcode" direction="ltr" autocomplete="off" required [profile]="scannerAllowed ? keyboardWedgeProfile : false" (scanDetected)="handleWedgeScan($event)" (scanRejected)="message = $event" (enterPressed)="scan()"></app-scanner-input><button [disabled]="saving || reportLoading">ثبت اسکن</button></form>
@if(inputPolicy && !scannerAllowed){<p role="status">اسکنر صفحه‌کلید برای انبارگردانی غیرفعال است؛ بارکد را دستی وارد کنید.</p>}}@if(reportLoading){<app-loading-state message="در حال دریافت گزارش انبارگردانی…" size="small" align="start" />}@else if(reportError){<app-inline-alert kind="error" title="دریافت گزارش ناموفق بود" [message]="reportError" actionLabel="تلاش دوباره" [dismissible]="true" (actionRequested)="show(session)" (dismissed)="reportError = ''" />}@else if(report){<p>نسخهٔ مورد انتظار: {{report.expectedItems}} · نسخهٔ پیدا‌شده از فهرست: {{report.foundExpectedItems}} · مفقود: {{report.missingItems.length}} · نسخهٔ اضافه: {{report.unexpectedItems.length}} · ناشناخته: {{report.unknownBarcodes}} · کل اسکن‌ها: {{report.totalScans}}</p>
@if(report.changedItems.length){<h3>تغییر وضعیت یا محل پس از شروع جلسه</h3>@for(item of report.changedItems;track item.bookItemId){<p><bdi>{{item.barcode}}</bdi> · وضعیت: {{item.expectedStatus}} ← {{item.currentStatus}} · محل: {{item.expectedLocationCode || 'نامشخص'}} ← {{item.currentLocationCode || 'نامشخص'}}</p>}}
@if(report.missingItems.length){<h3>نسخه‌های مفقود (هنوز اسکن نشده‌اند)</h3>@for(item of report.missingItems;track item.bookItemId){<p><bdi>{{item.barcode}}</bdi> · شناسه نسخه {{item.bookItemId}} · وضعیت زمان شروع: {{item.expectedStatus}}</p>}}
@if(report.unexpectedItems.length){<h3>نسخه‌های اضافه خارج از تصویر اولیه</h3>@for(item of report.unexpectedItems;track item.id){<p><bdi>{{item.barcode}}</bdi> · شناسه نسخه {{item.bookItemId}} · {{item.scannedAt}}</p>}}@if(!report.scans.length){<p>اسکنی ثبت نشده است.</p>}@for(item of report.scans;track item.id){<p><bdi>{{item.barcode}}</bdi> · {{item.bookItemId ? 'نسخه '+item.bookItemId : 'ناشناخته'}} · {{item.scannedAt}}</p>}}</section>}</main>`,styles:[`.page{max-width:1000px;margin:auto;padding:1.5rem 1rem 4rem}.panel{background:var(--app-light-bg-secondary);color:var(--app-light-text-primary);border:1px solid var(--app-light-border-color);border-radius:12px;padding:1rem;margin-block:1rem}.row{display:flex;flex-wrap:wrap;gap:.7rem;align-items:end}.record{border-block-start:1px solid var(--app-light-border-color);padding-block:1rem}label{display:grid;gap:.3rem}input{min-height:44px;padding:.5rem;border:1px solid var(--app-light-border-color-stronger);border-radius:6px;color:inherit;background:inherit}button{min-height:44px;padding:.5rem 1rem;border:0;border-radius:6px;background:var(--app-brand-primary);color:var(--app-on-brand)}button:disabled{opacity:.55}.error{border:2px solid var(--app-danger-text);padding:.6rem}`]})
export class InventoryComponent implements OnInit {
 private readonly http=inject(HttpClient);private readonly destroy=inject(DestroyRef);private readonly confirm=inject(ConfirmationService);private readonly pendingKeys=inject(PendingMutationKeyService);private readonly url=`${environment.apiUrl}/admin/inventory/sessions`;
 sessions:Session[]=[];selected:Session|null=null;report:InventoryReport|null=null;loading=false;saving=false;reportLoading=false;error='';reportError='';message='';name='';location='';barcode='';
 inputPolicy: InputFormPolicy | null = null;
 get keyboardWedgeProfile(): InputDeviceRuntimeProfile | null {
  return keyboardWedgeProfileFor(this.inputPolicy);
 }
 get scannerAllowed(): boolean {
  const policy = this.inputPolicy;
  return isKeyboardWedgeAllowed(policy);
 }
 private readonly inputDevices = inject(InputDeviceService);
 ngOnInit():void{
  this.inputDevices.effectivePolicy('inventory-stocktake')
   .pipe(takeUntilDestroyed(this.destroy))
   .subscribe({
    next: policy => { this.inputPolicy = policy; },
    error: () => { this.inputPolicy = null; },
   });
  this.load();
 }
 load():void{if(this.loading)return;this.loading=true;this.error='';this.http.get<Session[]>(this.url).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:items=>{this.sessions=items;this.loading=false;},error:error=>{this.loading=false;this.error=apiErrorMessage(error);}});}
 create():void{
  if(this.saving || !this.name.trim()){this.error='نام جلسه الزامی است.';return;}
  this.saving=true;this.error='';
  const payload={name:this.name.trim(),locationCode:this.location.trim() || null};
  this.pendingKeys.withKey('inventory:create',payload,key=>
    this.http.post<Session>(this.url,payload,{headers:{'Idempotency-Key':key}}),
  ).pipe(takeUntilDestroyed(this.destroy)).subscribe({
    next:value=>{this.saving=false;this.name='';this.location='';this.message='جلسه ایجاد شد.';this.load();this.show(value);},
    error:error=>{this.saving=false;this.error=apiErrorMessage(error);},
  });
 }
 show(session:Session):void{this.focusBarcode();if(this.reportLoading)return;this.selected=session;this.report=null;this.reportLoading=true;this.reportError='';this.http.get<InventoryReport>(`${this.url}/${session.id}/report`).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:value=>{this.report=value;this.reportLoading=false;},error:error=>{this.reportLoading=false;this.reportError=apiErrorMessage(error);}});}
 scan():void{const session=this.selected;const barcode=this.barcode.trim();if(!session || session.status!=='OPEN' || !barcode || this.saving || this.reportLoading)return;this.saving=true;this.error='';this.http.post<{scanId:number;found:boolean;duplicate?:boolean}>(`${this.url}/${session.id}/scan`,{barcode}).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:value=>{this.saving=false;this.barcode='';this.message=value.duplicate?'این بارکد قبلاً در همین جلسه ثبت شده است و دوباره شمرده نشد.':value.found?'نسخه اسکن شد.':'بارکد ناشناخته ثبت شد.';this.show(session);},error:error=>{this.saving=false;this.error=`${apiErrorMessage(error)} پیش از تکرار، گزارش را بازخوانی کنید.`;this.show(session);}});}
 /** ردیف ۵۷ — اسکنر wedge بدون پیکربندی سرور؛ ورودی پس از هر اسکن دوباره فعال می‌ماند. */
 handleWedgeScan(value:string):void{this.barcode=value;this.scan();}
 private focusBarcode():void{if(typeof document==='undefined')return;setTimeout(()=>document.getElementById('inventoryBarcode')?.focus(),0);}
 async close(session:Session):Promise<void>{if(this.saving)return;this.saving=true;const ok=await this.confirm.confirm({title:'بستن انبارگردانی',message:`جلسهٔ «${session.name}» بسته شود؟ پس از بستن، اسکن جدید پذیرفته نمی‌شود.`,confirmLabel:'بستن جلسه'});if(!ok || this.destroy.destroyed){this.saving=false;return;}this.http.post<Session>(`${this.url}/${session.id}/close`,{}).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:value=>{this.saving=false;this.message='جلسه بسته شد.';this.load();this.show(value);},error:error=>{this.saving=false;this.error=apiErrorMessage(error);this.load();}});}
}
