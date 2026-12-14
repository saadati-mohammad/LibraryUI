import { ChangeDetectionStrategy, Component, OnInit, inject, signal, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { catchError, merge, of, Subject, switchMap } from 'rxjs';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PublicBook } from '../../core/model/public-catalog.model';
import { PublicCatalogService } from '../../core/service/public-catalog.service';
import { PublicNavComponent } from '../../shared/component/public-nav/public-nav.component';
import { AuthService } from '../../core/service/auth.service';
import { MemberAccountService } from '../../core/service/member-account.service';

@Component({ selector:'app-public-book-detail', imports:[RouterLink,PublicNavComponent], template:`
  <app-public-nav/><main class="detail-page">@if(loading()){<p role="status">در حال دریافت اطلاعات کتاب…</p>}@else if(error()){<section class="not-found" role="alert"><h1>دریافت اطلاعات کتاب ناموفق بود</h1><p>اتصال را بررسی کنید و دوباره تلاش کنید.</p><button type="button" (click)="retry()">تلاش دوباره</button></section>}@else if(!book()){<section class="not-found"><h1>کتاب پیدا نشد</h1><p>این عنوان در فهرست فعال کتابخانه موجود نیست.</p><a routerLink="/catalog">بازگشت به فهرست</a></section>}@else{@let item=book()!;
    <nav class="breadcrumb" aria-label="مسیر صفحه"><a routerLink="/">خانه</a><span aria-hidden="true">/</span><a routerLink="/catalog">فهرست کتاب‌ها</a><span aria-hidden="true">/</span><span>{{item.title}}</span></nav>
    <article class="book-detail"><div class="cover">@if(item.hasCover){<img [src]="cover(item.id)" [alt]="'جلد کتاب '+item.title">}@else{<span aria-hidden="true">❧</span><small>کتابخانه</small>}</div><div class="description"><p class="eyebrow">{{item.subject||'کتاب'}}</p><h1>{{item.title}}</h1><p class="author">{{item.author}}</p>@if(item.summary||item.description){<p class="summary">{{item.summary||item.description}}</p>}<dl>@if(item.workTitle || (item.workId ?? null) !== null){<div><dt>اثر</dt><dd>{{item.workTitle || 'بدون عنوان'}} @if((item.workId ?? null) !== null){ · شناسه {{item.workId}} }</dd></div>}@if(item.publisher){<div><dt>ناشر</dt><dd>{{item.publisher}}</dd></div>}@if(item.publicationDate){<div><dt>تاریخ انتشار</dt><dd>{{item.publicationDate}}</dd></div>}@if(item.isbn13){<div><dt>شابک</dt><dd dir="ltr">{{item.isbn13}}</dd></div>}@if(item.language){<div><dt>زبان</dt><dd>{{item.language}}</dd></div>}@if(item.pageCount){<div><dt>تعداد صفحه</dt><dd>{{item.pageCount}}</dd></div>}</dl>@if(message()){<p class="message" role="status">{{message()}}</p>}<div class="actions">@if(isMember()){<button type="button" (click)="reserve(item.id)" [disabled]="reserving()">{{reserving()?'در حال ثبت…':'رزرو این کتاب'}}</button>}@else{<a routerLink="/login" [queryParams]="{returnUrl:'/account?reserve='+item.id}">ورود برای رزرو کتاب</a>}<a class="secondary" routerLink="/catalog">بازگشت به فهرست</a></div></div></article>
  }</main>
`, styles:[`:host{display:block;min-height:100vh;background:#f8faf7;color:#183c33}.detail-page{width:min(1080px,calc(100% - 40px));margin:auto;padding:30px 0 80px}.breadcrumb{display:flex;gap:10px;align-items:center;flex-wrap:wrap;color:#718078;font-size:.9rem;margin-bottom:28px}.breadcrumb a{color:#34745f;text-decoration:none}.book-detail{display:grid;grid-template-columns:minmax(240px,350px) 1fr;gap:clamp(26px,6vw,70px);padding:clamp(20px,5vw,56px);background:#fff;border:1px solid #e0e8e2;border-radius:22px}.cover{height:430px;border-radius:15px;background:linear-gradient(145deg,#d6e5d9,#edf1df);display:flex;align-items:center;justify-content:center;flex-direction:column;color:#346451;font-size:5rem;overflow:hidden;position:relative;box-shadow:0 12px 28px #15382a14}.cover img{position:absolute;width:100%;height:100%;object-fit:cover}.cover small{font-size:1rem}.eyebrow{color:#34745f;font-weight:bold}.description h1{font-size:clamp(2rem,5vw,3.4rem);line-height:1.4;margin:0}.author{font-size:1.25rem;color:#61756b}.summary{line-height:2;color:#344e43;white-space:pre-line;margin:26px 0}.description dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 18px;margin:24px 0}.description dl div{border-top:1px solid #e6ece8;padding-top:10px}.description dt{font-size:.85rem;color:#718078}.description dd{margin:5px 0 0;font-weight:600;overflow-wrap:anywhere}.actions{display:flex;gap:12px;flex-wrap:wrap;margin-top:30px}.actions a,.actions button,.not-found>a,.not-found>button{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:10px 18px;border:0;border-radius:11px;background:#155e4b;color:#fff;text-decoration:none;font:inherit;font-weight:bold;cursor:pointer}.actions button:disabled{opacity:.65;cursor:wait}.actions .secondary{background:#e8f1eb;color:#155e4b}.message{padding:12px;background:#e6f1e9;border-radius:10px;color:#235c44}.not-found{padding:44px;background:white;border-radius:16px}.not-found p{color:#66796f;line-height:1.8}@media(max-width:700px){.detail-page{width:calc(100% - 32px);padding-top:22px}.book-detail{grid-template-columns:1fr;padding:18px;gap:24px}.cover{height:min(90vw,360px);max-width:300px;width:100%;margin:auto}.description dl{grid-template-columns:1fr 1fr}.actions a,.actions button{flex:1}}`],
 changeDetection:ChangeDetectionStrategy.OnPush })
export class PublicBookDetailComponent implements OnInit {
 private readonly destroyRef=inject(DestroyRef);private readonly route=inject(ActivatedRoute);private readonly service=inject(PublicCatalogService);private readonly title=inject(Title);private readonly meta=inject(Meta);private readonly auth=inject(AuthService);private readonly memberApi=inject(MemberAccountService);
 private readonly retryRequests = new Subject<void>();
 readonly error=signal(false);readonly book=signal<PublicBook|null>(null);readonly loading=signal(true);readonly reserving=signal(false);readonly message=signal<string|null>(null);readonly isMember=()=>this.auth.isAuthenticated()&&this.auth.role()?.toUpperCase()==='MEMBER';
 ngOnInit():void {
  this.route.paramMap.pipe(switchMap(params => merge(of(undefined), this.retryRequests).pipe(switchMap(() => {
    const id = Number(params.get('id'));
    this.loading.set(true); this.book.set(null); this.message.set(null); this.error.set(false);
    if (!Number.isSafeInteger(id) || id < 1) return of(null);
    return this.service.get(id).pipe(catchError((failure: unknown) => {
      if (!(failure instanceof HttpErrorResponse) || failure.status !== 404) this.error.set(true);
      return of(null);
    }));
  }))), takeUntilDestroyed(this.destroyRef)).subscribe(item => {
    this.book.set(item); this.loading.set(false);
    if (item) { this.title.setTitle(`${item.title} | فهرست کتابخانه`); this.meta.updateTag({name:'description',content:item.summary||item.description||`${item.title}، نوشتهٔ ${item.author}`}); }
    else this.title.setTitle(this.error() ? 'خطا در دریافت کتاب | کتابخانه' : 'کتاب پیدا نشد | کتابخانه');
  });
 }

 retry():void{this.retryRequests.next();}
 cover(id:number):string{return this.service.coverUrl(id);}
 reserve(bookId:number):void{this.reserving.set(true);this.message.set(null);this.memberApi.reserve(bookId).subscribe({next:()=>{this.reserving.set(false);this.message.set('رزرو ثبت شد. وضعیت آن را در حساب کاربری ببینید.');},error:()=>{this.reserving.set(false);this.message.set('رزرو ثبت نشد؛ ممکن است برای این عنوان رزرو فعال داشته باشید.')}});}
}
