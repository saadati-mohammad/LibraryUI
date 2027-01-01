import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { PublicCategory } from '../../core/model/public-catalog.model';
import { PublicCatalogService } from '../../core/service/public-catalog.service';
import { PublicNavComponent } from '../../shared/component/public-nav/public-nav.component';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { EmptyStateComponent } from '../../shared/component/empty-state/empty-state.component';
import { LoadingStateComponent } from '../../shared/component/loading-state/loading-state.component';

@Component({ selector: 'app-public-categories', imports: [RouterLink, PublicNavComponent, InlineAlertComponent, EmptyStateComponent, LoadingStateComponent], template: `
  <app-public-nav/><main class="categories"><p class="eyebrow">فهرست موضوعی</p><h1>از موضوع دلخواهتان شروع کنید</h1><p class="lead">موضوع‌ها از اطلاعات کتاب‌های فعال فهرست شده‌اند.</p>
  @if(loading()){<app-loading-state message="در حال دریافت موضوع‌ها…" />}@else if(error()){<app-inline-alert kind="error" title="دریافت موضوع‌ها ناموفق بود" message="اتصال یا دسترسی را بررسی کنید." actionLabel="تلاش دوباره" (actionRequested)="load()" />}@else if(!items().length){<app-empty-state title="هنوز موضوعی ثبت نشده است" message="پس از ثبت کتاب‌های دارای موضوع، دسته‌بندی‌ها در این بخش ظاهر می‌شوند." symbol="✳" />}@else{<div class="grid">@for(item of items();track item.name){<a routerLink="/catalog" [queryParams]="{subject:item.name}"><span aria-hidden="true">✳</span><strong>{{item.name}}</strong><small>{{item.titleCount}} عنوان</small><b aria-hidden="true">←</b></a>}</div>}</main>
  <footer><a routerLink="/">بازگشت به صفحهٔ اصلی</a></footer>
`, styles: [`:host{display:block;min-height:100vh;background:var(--app-page-bg);color:var(--app-brand-text)}.categories{width:min(1080px,calc(100% - 40px));margin:auto;padding:50px 0 80px}.eyebrow{color:var(--app-brand-link);font-weight:bold}.categories h1{font-size:clamp(2rem,5vw,3.1rem);margin:0}.lead{color:var(--app-text-muted);margin:10px 0 26px}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.grid a{position:relative;display:grid;grid-template-columns:35px 1fr;align-items:center;gap:5px 12px;padding:20px;background:var(--app-surface);border:1px solid var(--app-light-border-color);border-radius:15px;color:inherit;text-decoration:none}.grid a:hover{border-color:var(--app-brand-link)}.grid a>span{grid-row:span 2;color:var(--app-brand-link);font-size:1.6rem}.grid strong{overflow-wrap:anywhere}.grid small{color:var(--app-text-muted)}.grid b{position:absolute;left:17px;color:var(--app-brand-link)}.empty{padding:28px;background:var(--app-surface);border-radius:14px;color:var(--app-text-muted)}footer{text-align:center;padding:22px;border-top:1px solid var(--app-light-border-color)}footer a{color:var(--app-brand-link);text-decoration:none;font-weight:bold}@media(max-width:720px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:480px){.grid{grid-template-columns:1fr}.categories{width:calc(100% - 32px);padding-top:32px}}`],
  changeDetection: ChangeDetectionStrategy.OnPush })
export class PublicCategoriesComponent implements OnInit {
  private readonly service = inject(PublicCatalogService);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  readonly items = signal<PublicCategory[]>([]); readonly loading = signal(true); readonly error = signal(false);
  ngOnInit(): void { this.title.setTitle('موضوع‌های کتاب | کتابخانه'); this.meta.updateTag({name:'description',content:'مرور دسته‌بندی‌های واقعی کتابخانه.'}); this.load(); }
  load(): void { this.loading.set(true);this.error.set(false);this.service.categories().subscribe({next:items=>{this.items.set(items);this.loading.set(false);},error:()=>{this.error.set(true);this.loading.set(false);}}); }
}
