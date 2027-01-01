import { ChangeDetectionStrategy, Component, ElementRef, Injector, OnInit, ViewChild, afterNextRender, inject, signal, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { catchError, merge, of, Subject, Subscription, switchMap } from 'rxjs';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PublicBook } from '../../core/model/public-catalog.model';
import { PublicCatalogService } from '../../core/service/public-catalog.service';
import { CanonicalUrlService } from '../../core/service/canonical-url.service';
import { PublicNavComponent } from '../../shared/component/public-nav/public-nav.component';
import { AuthService } from '../../core/service/auth.service';
import { MemberAccountService } from '../../core/service/member-account.service';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { coverColor } from '../../core/util/cover-color.util';
import { BookCoverComponent } from '../../shared/component/book-cover/book-cover.component';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { EmptyStateComponent } from '../../shared/component/empty-state/empty-state.component';
import { LoadingStateComponent } from '../../shared/component/loading-state/loading-state.component';

@Component({ selector:'app-public-book-detail', imports:[RouterLink,PublicNavComponent,BookCoverComponent,InlineAlertComponent,EmptyStateComponent,LoadingStateComponent], host:{'document:keydown.escape':'closeZoom()'}, template:`
  <app-public-nav/><main class="detail-page">@if(loading()){<app-loading-state message="در حال دریافت اطلاعات کتاب…" />}@else if(error()){<app-inline-alert kind="error" title="دریافت اطلاعات کتاب ناموفق بود" message="اتصال را بررسی کنید و دوباره تلاش کنید." actionLabel="تلاش دوباره" (actionRequested)="retry()" />}@else if(!book()){<section class="not-found"><app-empty-state title="کتاب پیدا نشد" message="این عنوان در فهرست فعال کتابخانه موجود نیست." symbol="⌕" compact /><a routerLink="/catalog">بازگشت به فهرست</a></section>}@else{@let item=book()!;
    <nav class="breadcrumb" aria-label="مسیر صفحه"><a routerLink="/">خانه</a><span aria-hidden="true">/</span><a routerLink="/catalog">فهرست کتاب‌ها</a><span aria-hidden="true">/</span><span>{{item.title}}</span></nav>
    <article class="book-detail"><div class="cover"><app-book-cover [title]="item.title" [src]="item.hasCover ? cover(item.id) : null"
      [hasImage]="item.hasCover === true && !coverFailed()" aspectRatio="auto"
      (loadError)="coverFailed.set(true)" /><button type="button" class="cover-zoom-btn" (click)="openZoom($event)" [attr.aria-label]="'بزرگ‌نمایی جلد '+item.title">بزرگ‌نمایی جلد</button></div><div class="description"><p class="eyebrow">{{item.subject||'کتاب'}}</p><h1>{{item.title}}</h1><p class="author">{{item.author}}</p>@if(item.summary||item.description){<p class="summary">{{item.summary||item.description}}</p>}<dl>@if(item.workTitle || (item.workId ?? null) !== null){<div><dt>اثر</dt><dd>{{item.workTitle || 'بدون عنوان'}} @if((item.workId ?? null) !== null){ · شناسه {{item.workId}} }</dd></div>}@if(item.publisher){<div><dt>ناشر</dt><dd>{{item.publisher}}</dd></div>}@if(item.publicationDate){<div><dt>تاریخ انتشار</dt><dd>{{item.publicationDate}}</dd></div>}@if(item.isbn13){<div><dt>شابک</dt><dd dir="ltr">{{item.isbn13}}</dd></div>}@if(item.language){<div><dt>زبان</dt><dd>{{item.language}}</dd></div>}@if(item.pageCount){<div><dt>تعداد صفحه</dt><dd>{{item.pageCount}}</dd></div>}@if(item.copyCount !== null && item.copyCount !== undefined){<div><dt>تعداد نسخه</dt><dd>{{item.availableCopies !== null && item.availableCopies !== undefined ? item.availableCopies + ' از ' + item.copyCount + ' موجود' : item.copyCount + ' نسخه'}}</dd></div>}</dl>@if(message()){<p class="message" role="status">{{message()}}</p>}<div class="actions">@if(isMember()){<button type="button" (click)="reserve(item.id)" [disabled]="reserving()">{{reserving()?'در حال ثبت…':'رزرو این کتاب'}}</button>}@else{<a routerLink="/login" [queryParams]="{returnUrl:'/account?reserve='+item.id}">ورود برای رزرو کتاب</a>}<button class="secondary" type="button" (click)="copyLink(item.id)">کپی پیوند کتاب</button><button class="secondary" type="button" (click)="copyCitation(item)">کپی مشخصات کتاب</button><button class="secondary" type="button" (click)="copyRis(item)">کپی ارجاع RIS</button><button class="secondary" type="button" (click)="copyBibtex(item)">کپی BibTeX</button><button class="secondary" type="button" (click)="share(item)">اشتراک کتاب</button><button class="secondary" type="button" [disabled]="qrLoading()" (click)="showQr(item.id)">نمایش کد QR پیوند</button><a class="secondary" routerLink="/catalog">بازگشت به فهرست</a></div>@if(qrUrl();as qr){<div class="qr"><img [src]="qr" alt="کد QR پیوند این کتاب"><button type="button" (click)="qrUrl.set(null)">بستن کد</button></div>}</div></article>
    @if(similar().length){<section class="related" aria-labelledby="similar-title"><h2 id="similar-title">کتاب‌های مشابه</h2><div class="related-grid">@for(rel of similar();track rel.id){<a [routerLink]="['/books',rel.id]"><strong>{{rel.title}}</strong><small>{{rel.author}}</small></a>}</div></section>}
    @if(sameAuthor().length){<section class="related" aria-labelledby="author-title"><h2 id="author-title">از همین نویسنده</h2><div class="related-grid">@for(rel of sameAuthor();track rel.id){<a [routerLink]="['/books',rel.id]"><strong>{{rel.title}}</strong><small>{{rel.subject||''}}</small></a>}</div></section>}
    <div class="sticky-cta">@if(isMember()){<button type="button" (click)="reserve(item.id)" [disabled]="reserving()">{{reserving()?'در حال ثبت…':'رزرو این کتاب'}}</button>}@else{<a routerLink="/login" [queryParams]="{returnUrl:'/account?reserve='+item.id}">ورود برای رزرو کتاب</a>}</div>
    @if(zoomCover()){<div #zoomDialog class="cover-zoom" role="dialog" aria-modal="true" tabindex="-1" [attr.aria-label]="'جلد بزرگ‌شدهٔ '+item.title" (click)="onZoomBackdrop($event)" (keydown)="onZoomKeydown($event)"><div class="cover-zoom-inner">@if(item.hasCover && !coverFailed()){<img [src]="cover(item.id)" [alt]="'جلد کتاب '+item.title">}@else{<span class="zoom-initials" [style.background-color]="coverColor(item.title)">{{initials(item.title)}}</span>}<button #zoomCloseButton type="button" (click)="closeZoom()">بستن بزرگ‌نمایی</button></div></div>}
  }</main>
`, styles:[`:host{display:block;min-height:100vh;background:var(--app-page-bg);color:var(--app-brand-text)}.detail-page{width:min(1080px,calc(100% - 40px));margin:auto;padding:30px 0 80px}.breadcrumb{display:flex;gap:10px;align-items:center;flex-wrap:wrap;color:var(--app-text-muted);font-size:.9rem;margin-bottom:28px}.breadcrumb a{color:var(--app-brand-link);text-decoration:none}.book-detail{display:grid;grid-template-columns:minmax(240px,350px) 1fr;gap:clamp(26px,6vw,70px);padding:clamp(20px,5vw,56px);background:var(--app-surface);border:1px solid var(--app-light-border-color);border-radius:22px}.cover{height:430px;border-radius:15px;background:linear-gradient(145deg,var(--app-brand-200),var(--app-warning-bg));display:flex;align-items:center;justify-content:center;flex-direction:column;color:var(--app-brand-text);font-size:5rem;overflow:hidden;position:relative;box-shadow:0 12px 28px rgb(var(--app-brand-primary-rgb) / 0.08)}.cover app-book-cover{position:absolute;inset:0;width:100%;height:100%}.cover img{position:absolute;width:100%;height:100%;object-fit:cover}.cover>span{flex:1;width:100%;display:flex;align-items:center;justify-content:center;border-radius:12px;font-weight:800}.cover small{font-size:1rem}.eyebrow{color:var(--app-brand-link);font-weight:bold}.description h1{font-size:clamp(2rem,5vw,3.4rem);line-height:1.4;margin:0}.author{font-size:1.25rem;color:var(--app-text-muted)}.summary{line-height:2;color:var(--app-brand-text);white-space:pre-line;margin:26px 0}.description dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 18px;margin:24px 0}.description dl div{border-top:1px solid var(--app-brand-300);padding-top:10px}.description dt{font-size:.85rem;color:var(--app-text-muted)}.description dd{margin:5px 0 0;font-weight:600;overflow-wrap:anywhere}.actions{display:flex;gap:12px;flex-wrap:wrap;margin-top:30px}.actions a,.actions button,.not-found>a,.not-found>button{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:10px 18px;border:0;border-radius:11px;background:var(--app-brand-primary);color:var(--app-on-brand);text-decoration:none;font:inherit;font-weight:bold;cursor:pointer}.actions button:disabled{opacity:.65;cursor:wait}.actions .secondary{background:var(--app-success-bg);color:var(--app-brand-link)}.qr{margin-top:1rem;display:flex;gap:1rem;align-items:center;flex-wrap:wrap}.qr img{width:180px;height:180px;background:var(--app-surface)}.qr button{min-height:44px;padding:.5rem 1rem}.message{padding:12px;background:var(--app-success-bg);border-radius:10px;color:var(--app-brand-text)}.cover-zoom-btn{position:absolute;inset-inline-start:10px;bottom:10px;z-index:2;min-height:36px;padding:6px 12px;border:0;border-radius:9px;background:rgb(255 255 255 / .92);color:var(--app-brand-primary);font:inherit;font-weight:700;cursor:pointer}.related{margin-top:2rem}.related h2{font-size:1.35rem;margin:0 0 1rem}.related-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:.75rem}.related-grid a{display:flex;flex-direction:column;gap:.25rem;padding:.9rem 1rem;background:var(--app-surface);border:1px solid var(--app-light-border-color);border-radius:12px;color:var(--app-brand-text);text-decoration:none}.related-grid a:hover,.related-grid a:focus-visible{border-color:var(--app-brand-primary)}.related-grid small{color:var(--app-text-muted)}
.cover-zoom{position:fixed;inset:0;z-index:100;background:rgb(6 18 14 / .82);display:flex;align-items:center;justify-content:center;padding:24px;cursor:zoom-out}
.cover-zoom-inner{position:relative;background:var(--app-surface);border-radius:16px;padding:16px;max-width:min(92vw,560px);display:flex;flex-direction:column;gap:12px;align-items:center}
.cover-zoom-inner img{max-width:100%;max-height:70vh;object-fit:contain;border-radius:10px}
.cover-zoom-inner .zoom-initials{display:flex;align-items:center;justify-content:center;width:min(70vw,320px);aspect-ratio:3/4;border-radius:12px;color:var(--app-on-brand);font-size:4rem;font-weight:800}
.cover-zoom-inner button{min-height:44px;padding:.5rem 1.2rem;border:0;border-radius:10px;background:var(--app-brand-primary);color:var(--app-on-brand);font:inherit;font-weight:700;cursor:pointer}
.sticky-cta{display:none}
.not-found{padding:44px;background:var(--app-surface);border-radius:16px}.not-found p{color:var(--app-text-muted);line-height:1.8}@media(max-width:700px){.detail-page{width:calc(100% - 32px);padding-top:22px;padding-bottom:96px}.sticky-cta{display:flex;position:fixed;inset-inline:0;bottom:0;z-index:30;padding:10px 16px calc(10px + env(safe-area-inset-bottom));background:var(--app-surface);border-top:1px solid var(--app-light-border-color);box-shadow:0 -6px 18px rgb(21 56 42 / .12)}.sticky-cta button,.sticky-cta a{flex:1;display:inline-flex;align-items:center;justify-content:center;min-height:46px;border:0;border-radius:11px;background:var(--app-brand-primary);color:var(--app-on-brand);text-decoration:none;font:inherit;font-weight:700;cursor:pointer}.book-detail{grid-template-columns:1fr;padding:18px;gap:24px}.cover{height:min(90vw,360px);max-width:300px;width:100%;margin:auto}.description dl{grid-template-columns:1fr 1fr}.actions a,.actions button{flex:1}}`],
 changeDetection:ChangeDetectionStrategy.OnPush })
export class PublicBookDetailComponent implements OnInit {
 @ViewChild('zoomDialog') private zoomDialog?: ElementRef<HTMLElement>;
 @ViewChild('zoomCloseButton') private zoomCloseButton?: ElementRef<HTMLButtonElement>;
 private zoomReturnFocus: HTMLElement | null = null;
 private readonly injector = inject(Injector);
 private readonly destroyRef=inject(DestroyRef);private readonly route=inject(ActivatedRoute);private readonly service=inject(PublicCatalogService);private readonly title=inject(Title);private readonly meta=inject(Meta);private readonly canonical=inject(CanonicalUrlService);private readonly auth=inject(AuthService);private readonly memberApi=inject(MemberAccountService);
 private readonly retryRequests = new Subject<void>();
 private relatedRequests = new Subscription();
 private relatedRequestId = 0;
 private reservationRequestId = 0;
 readonly error=signal(false);readonly zoomCover=signal(false);readonly coverFailed=signal(false);readonly qrUrl=signal<string|null>(null);readonly qrLoading=signal(false);readonly book=signal<PublicBook|null>(null);readonly loading=signal(true);readonly reserving=signal(false);readonly message=signal<string|null>(null);readonly similar=signal<PublicBook[]>([]);readonly sameAuthor=signal<PublicBook[]>([]);readonly isMember=()=>this.auth.isAuthenticated()&&this.auth.role()?.toUpperCase()==='MEMBER';
 ngOnInit():void {
  this.destroyRef.onDestroy(() => this.clearJsonLd());
  this.route.paramMap.pipe(switchMap(params => merge(of(undefined), this.retryRequests).pipe(switchMap(() => {
    const id = Number(params.get('id'));
    this.relatedRequestId++;
    this.relatedRequests.unsubscribe();
    this.relatedRequests = new Subscription();
    this.similar.set([]);
    this.sameAuthor.set([]);
    this.reservationRequestId++;
    this.reserving.set(false);
    this.zoomCover.set(false);
    this.loading.set(true); this.book.set(null); this.message.set(null); this.error.set(false); this.coverFailed.set(false); this.qrUrl.set(null);
    if (!Number.isSafeInteger(id) || id < 1) return of(null);
    return this.service.get(id).pipe(catchError((failure: unknown) => {
      if (!(failure instanceof HttpErrorResponse) || failure.status !== 404) this.error.set(true);
      return of(null);
    }));
  }))), takeUntilDestroyed(this.destroyRef)).subscribe(item => {
    this.book.set(item); this.setJsonLd(item); this.loading.set(false); if (item) this.loadRelated(item);
    if (item) {
      const pageTitle = `${item.title} | فهرست کتابخانه`;
      const description = item.summary || item.description || `${item.title}، نوشتهٔ ${item.author}`;
      this.title.setTitle(pageTitle);
      this.canonical.set(`/books/${item.id}`);
      this.meta.updateTag({ property: 'og:title', content: pageTitle });
      this.meta.updateTag({ name: 'description', content: description });
      this.meta.updateTag({ property: 'og:description', content: description });
      this.meta.updateTag({ property: 'og:type', content: 'book' });
      this.meta.updateTag({ name: 'robots', content: 'index,follow' });
    } else {
      const fallback = this.error() ? 'خطا در دریافت کتاب | کتابخانه' : 'کتاب پیدا نشد | کتابخانه';
      this.title.setTitle(fallback);
      this.meta.updateTag({ property: 'og:title', content: fallback });
      this.meta.updateTag({ name: 'robots', content: 'noindex,follow' });
    }
  });
 }

 retry():void{this.retryRequests.next();}
 cover(id:number):string{return this.service.coverUrl(id);}
 coverColor(title:string):string{return coverColor(title);}
 loadRelated(item:PublicBook):void{
    this.relatedRequests.unsubscribe();
    this.relatedRequests = new Subscription();
    const requestId = ++this.relatedRequestId;
    this.similar.set([]);
    this.sameAuthor.set([]);

    if (item.subject) {
      try {
        const request = this.service.list({ subject: item.subject, page: 0, size: 12 })
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: page => {
              if (requestId === this.relatedRequestId && this.book()?.id === item.id) {
                this.similar.set(page.content.filter(book => book.id !== item.id).slice(0, 4));
              }
            },
            error: () => undefined,
          });
        this.relatedRequests.add(request);
      } catch { /* related sections are best-effort */ }
    }

    if (item.author) {
      try {
        const request = this.service.list({ q: item.author, page: 0, size: 12 })
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: page => {
              if (requestId === this.relatedRequestId && this.book()?.id === item.id) {
                this.sameAuthor.set(page.content.filter(book => book.id !== item.id).slice(0, 4));
              }
            },
            error: () => undefined,
          });
        this.relatedRequests.add(request);
      } catch { /* related sections are best-effort */ }
    }
  }
 reserve(bookId:number):void{
  if(this.reserving() || this.book()?.id !== bookId)return;
  const requestId=++this.reservationRequestId;
  this.reserving.set(true);
  this.message.set(null);
  this.memberApi.reserve(bookId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
   next:()=>{
    if(requestId!==this.reservationRequestId || this.book()?.id!==bookId)return;
    this.reserving.set(false);
    this.message.set('رزرو ثبت شد. وضعیت آن را در حساب کاربری ببینید.');
   },
   error:(error:unknown)=>{
    if(requestId!==this.reservationRequestId || this.book()?.id!==bookId)return;
    this.reserving.set(false);
    this.message.set(`${apiErrorMessage(error,'ثبت رزرو ممکن نشد.')} پیش از تکرار وضعیت رزروها را در حساب خود بررسی کنید.`);
   },
  });
 }
 async copyLink(id:number):Promise<void>{if(typeof window==='undefined')return;await this.copyText(new URL(`/books/${id}`,window.location.origin).href,'پیوند کتاب کپی شد.');}
 initials(title:string):string{return title.trim().split(/\s+/u).filter(Boolean).slice(0,2).map(word=>Array.from(word)[0]).join('')||'ک';}
 async showQr(id:number):Promise<void>{
  if(typeof window==='undefined'||this.qrLoading())return;
  this.qrLoading.set(true);
  try{const qr=await import('qrcode');const data=await qr.toDataURL(new URL(`/books/${id}`,window.location.origin).href,{width:220,margin:1,errorCorrectionLevel:'M'});if(!this.destroyRef.destroyed&&this.book()?.id===id)this.qrUrl.set(data);}
  catch{if(!this.destroyRef.destroyed)this.message.set('ساخت کد QR ممکن نشد.');}
  finally{if(!this.destroyRef.destroyed)this.qrLoading.set(false);}
 }
 async copyRis(item:PublicBook):Promise<void>{
  const clean=(value:string):string=>value.replace(/[\r\n]+/g,' ').trim();
  const lines=['TY  - BOOK',`TI  - ${clean(item.title)}`,`AU  - ${clean(item.author)}`];
  if(item.publisher)lines.push(`PB  - ${clean(item.publisher)}`);
  if(item.publicationDate)lines.push(`PY  - ${clean(item.publicationDate.slice(0,4))}`);
  if(item.isbn13)lines.push(`SN  - ${clean(item.isbn13)}`);
  lines.push('ER  - ');await this.copyText(lines.join('\r\n'),'ارجاع RIS کپی شد.');
 }
 async copyCitation(item:PublicBook):Promise<void>{
  // ردیف ۱۳۵ — خروجی ارجاع به سبک APA.
  const year=item.publicationDate?.slice(0,4);
  const apa=[`${item.author||'بدون نویسنده'}${year?` (${year})`:''}.`,`${item.title}.`,item.publisher?`${item.publisher}.`:null].filter(Boolean).join(' ');
  await this.copyText(apa,'ارجاع APA کپی شد.');
 }
 async copyBibtex(item:PublicBook):Promise<void>{
  // ردیف ۱۳۵ — خروجی ارجاع BibTeX.
  const clean=(value:string):string=>value.replace(/[{}\\]/g,'').replace(/[\r\n]+/g,' ').trim();
  const key=`${(item.author||'book').split(/\s+/u)[0]}${item.publicationDate?.slice(0,4)||''}${item.id??''}`;
  const fields=[`  title={${clean(item.title)}}`];
  if(item.author)fields.push(`  author={${clean(item.author)}}`);
  if(item.publisher)fields.push(`  publisher={${clean(item.publisher)}}`);
  if(item.publicationDate)fields.push(`  year={${item.publicationDate.slice(0,4)}}`);
  if(item.isbn13)fields.push(`  isbn={${item.isbn13}}`);
  await this.copyText(`@book{${key},\n${fields.join(',\n')}\n}`,'ارجاع BibTeX کپی شد.');
 }
 async share(item:PublicBook):Promise<void>{
  // ردیف ۱۳۵ — اشتراک با Web Share و پشتیبان کپی پیوند.
  if(typeof navigator==='undefined')return;
  const url=new URL(`/books/${item.id}`,window.location.origin).href;
  try{
   if(typeof navigator.share==='function'){
    await navigator.share({title:`${item.title} | کتابخانه`,text:`${item.title} — ${item.author||''}`.trim(),url});
    if(!this.destroyRef.destroyed)this.message.set('اشتراک انجام شد.');
   }else{
    await this.copyText(url,'پیوند اشتراک کپی شد.');
   }
  }catch{ /* کاربر اشتراک را لغو کرده باشد پیامی لازم نیست */ }
 }
 openZoom(event: Event):void{
  this.zoomReturnFocus = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
  this.zoomCover.set(true);
  afterNextRender(() => {
   if(!this.destroyRef.destroyed)this.zoomDialog?.nativeElement.focus({preventScroll:true});
  }, {injector:this.injector});
 }
 closeZoom():void{
  if(!this.zoomCover())return;
  this.zoomCover.set(false);
  const target=this.zoomReturnFocus;
  this.zoomReturnFocus=null;
  afterNextRender(() => {
   if(!this.destroyRef.destroyed && target?.isConnected)target.focus({preventScroll:true});
  }, {injector:this.injector});
 }
 onZoomKeydown(event:KeyboardEvent):void{
  if(event.key!=='Tab')return;
  // The dialog has one action; keep both Tab directions inside the modal.
  event.preventDefault();
  this.zoomCloseButton?.nativeElement.focus();
 }
 onZoomBackdrop(event:MouseEvent):void{if(event.target===event.currentTarget)this.closeZoom();}
 private jsonLd:HTMLScriptElement|null=null;
 private clearJsonLd():void{if(this.jsonLd){this.jsonLd.remove();this.jsonLd=null;}}
 private setJsonLd(item:PublicBook|null):void{
  // ردیف ۱۳۵ — دادهٔ ساخت‌یافته schema.org/Book برای موتورهای جستجو.
  if(typeof document==='undefined')return;
  this.clearJsonLd();
  if(!item)return;
  const data:Record<string,unknown>={'@context':'https://schema.org','@type':'Book','name':item.title,'url':new URL(`/books/${item.id}`,window.location.origin).href};
  if(item.author)data['author']={'@type':'Person',name:item.author};
  if(item.publisher)data['publisher']={'@type':'Organization',name:item.publisher};
  if(item.isbn13)data['isbn']=item.isbn13;
  if(item.publicationDate)data['datePublished']=item.publicationDate;
  if(item.language)data['inLanguage']=item.language;
  const script=document.createElement('script');
  script.type='application/ld+json';
  script.setAttribute('data-book-jsonld','');
  script.textContent=JSON.stringify(data);
  document.head.appendChild(script);
  this.jsonLd=script;
 }
 private async copyText(value:string,success:string):Promise<void>{try{if(typeof navigator==='undefined'||!navigator.clipboard)throw new Error('Clipboard unavailable');await navigator.clipboard.writeText(value);if(!this.destroyRef.destroyed)this.message.set(success);}catch{if(!this.destroyRef.destroyed)this.message.set('کپی ممکن نشد؛ دسترسی مرورگر به کلیپ‌بورد را بررسی کنید.');}}

}
