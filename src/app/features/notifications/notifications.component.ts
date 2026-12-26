import { HttpClient, HttpParams } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService } from '../../core/service/auth.service';
import { environment } from '../../../environments/environment';
import { PaginatedResponse } from '../../core/model/paginated-response.model';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { NotificationCounterService } from '../../core/service/notification-counter.service';
interface Notice { id:number; title:string; body:string|null; type:string; createdAt:string; readAt:string|null; }
@Component({selector:'app-notifications',imports:[RouterLink],changeDetection:ChangeDetectionStrategy.Eager,template:`
<main class="page" dir="rtl"><h1>اعلان‌ها</h1><p><a [routerLink]="isMember ? '/account' : '/dashboard'">بازگشت به حساب</a></p><div class="row"><button type="button" [disabled]="loading || saving" (click)="load(page)">بازخوانی</button><button type="button" [disabled]="loading || saving" (click)="readAll()">خواندن همه</button><span>خوانده‌نشده: {{unread ?? 'نامشخص'}}</span></div>
@if(error){<p role="alert">{{error}}</p><button type="button" (click)="load(page)">تلاش دوباره</button>}@if(loading){<p role="status">در حال دریافت اعلان‌ها…</p>}@else if(!notices.length && !error){<p>اعلانی وجود ندارد.</p>}
@for(item of notices;track item.id){<article class="panel"><h2>{{item.title}}</h2><p>{{item.body}}</p><p>{{item.createdAt}} · {{item.readAt?'خوانده‌شده':'خوانده‌نشده'}}</p>@if(!item.readAt){<button type="button" [disabled]="saving || loading" (click)="read(item)">علامت‌گذاری خوانده‌شده</button>}</article>}
@if(pages>1){<nav class="row" aria-label="صفحه‌بندی اعلان‌ها"><button type="button" [disabled]="page===0 || loading" (click)="load(page-1)">قبلی</button><span>{{page+1}} از {{pages}}</span><button type="button" [disabled]="page+1>=pages || loading" (click)="load(page+1)">بعدی</button></nav>}</main>`,styles:[`.page{max-width:960px;margin:auto;padding:1.5rem 1rem 4rem}.row{display:flex;gap:.6rem;flex-wrap:wrap;align-items:center}.panel{background:var(--app-light-bg-secondary);color:var(--app-light-text-primary);border:1px solid var(--app-light-border-color);padding:1rem;margin-block:1rem;border-radius:10px}button{min-height:44px;padding:.5rem 1rem;background:var(--app-brand-primary);color:var(--app-on-brand);border:0;border-radius:6px}button:disabled{opacity:.55}`]})
export class NotificationsComponent implements OnInit {
 readonly isMember=inject(AuthService).role()?.toUpperCase()==='MEMBER'; private readonly counter=inject(NotificationCounterService); private readonly http=inject(HttpClient);private readonly destroy=inject(DestroyRef);private readonly url=`${environment.apiUrl}/notifications`;
 private countRequest?:Subscription; notices:Notice[]=[];page=0;pages=0;unread:number|null=null;loading=false;saving=false;error='';
 ngOnInit():void{this.load();}
 load(page=0):void{if(this.loading||this.saving)return;this.loading=true;this.error='';this.unread=null;this.countRequest?.unsubscribe();this.http.get<PaginatedResponse<Notice>>(this.url,{params:new HttpParams().set('page',page).set('size',20)}).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:value=>{this.notices=value.content;this.page=value.number;this.pages=value.totalPages;this.loading=false;},error:error=>{this.loading=false;this.error=apiErrorMessage(error);}});this.countRequest=this.http.get<{count:number}>(`${this.url}/unread-count`).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:value=>this.unread=value.count,error:()=>{this.unread=null;}});}
 read(item:Notice):void{if(this.saving||this.loading)return;this.countRequest?.unsubscribe();this.unread=null;this.saving=true;this.error='';this.http.post<Notice>(`${this.url}/${item.id}/read`,{}).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:()=>{this.saving=false;this.load(this.page);this.counter.refresh();},error:error=>{this.saving=false;this.error=apiErrorMessage(error);}});}
 readAll():void{if(this.saving||this.loading)return;this.countRequest?.unsubscribe();this.unread=null;this.saving=true;this.error='';this.http.post<{updated:number}>(`${this.url}/read-all`,{}).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:()=>{this.saving=false;this.load(this.page);this.counter.refresh();},error:error=>{this.saving=false;this.error=apiErrorMessage(error);}});}
}
