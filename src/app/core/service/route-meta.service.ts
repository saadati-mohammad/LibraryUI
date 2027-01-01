import { DOCUMENT, DestroyRef, Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';

const ROUTE_DESCRIPTIONS: Record<string, string> = {
  '/': 'جست‌وجو و کشف کتاب‌های تازه و موضوع‌های کتابخانه.',
  '/catalog': 'جست‌وجو و مرور کتاب‌های ثبت‌شده در فهرست کتابخانه.',
  '/categories': 'مرور موضوع‌ها و دسته‌بندی کتاب‌های فعال کتابخانه.',
  '/about': 'اطلاعات و معرفی کتابخانه و خدمات آن.',
  '/hours': 'ساعات کاری و راه‌های تماس با کتابخانه.',
  '/contact': 'راه‌های ارتباط با کتابخانه.',
  '/rules': 'قوانین استفاده، امانت و رزرو کتابخانه.',
  '/faq': 'پاسخ پرسش‌های متداول دربارهٔ خدمات کتابخانه.',
  '/privacy': 'سیاست حریم خصوصی و کوکی‌های سامانهٔ کتابخانه.',
  '/accessibility': 'بیانیهٔ دسترس‌پذیری و راه‌های استفاده از سامانه.',
};


/**
 * Route-level SEO defaults: canonical/og:url follow the active route and
 * robots defaults to noindex for operational/account routes. Only explicit
 * public discovery and static information routes are indexable. A page may
 * tighten indexing after an asynchronous lookup (for example a missing book).
 */
@Injectable({ providedIn: 'root' })
export class RouteMetaService {
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);
  private readonly destroy = inject(DestroyRef);

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroy),
      )
      // TitleStrategy و عنوان‌های کامپوننت روی همین ناوبری اعمال می‌شوند؛
      // یک microtask بعداً خواندن، آخرین مقدار را می‌بیند.
      .subscribe(() => queueMicrotask(() => this.sync()));
  }

  /** هم‌راستاکردن دستی بعد از تغییر عنوان به‌صورت غیرهم‌زمان (مثلاً جزئیات کتاب). */
  syncNow(): void {
    this.sync();
  }

  private sync(): void {
    const view = this.document.defaultView;
    const path = this.router.url.split(/[?#]/)[0];
    const title = this.title.getTitle();
    if (title) this.meta.updateTag({ property: 'og:title', content: title });
    const description = ROUTE_DESCRIPTIONS[path]
      ?? (path.startsWith('/books/') ? 'جزئیات کتاب، مشخصات نشر و اطلاعات موجود در فهرست کتابخانه.' : title);
    if (description) {
      this.meta.updateTag({ name: 'description', content: description });
      this.meta.updateTag({ property: 'og:description', content: description });
    }
    const publicStaticPaths = new Set([
      '/', '/catalog', '/categories', '/about', '/hours', '/contact',
      '/rules', '/faq', '/privacy', '/accessibility',
    ]);
    const isPublicBook = /^\\/books\\/[1-9]\\d*$/.test(path);
    const isPublicPage = publicStaticPaths.has(path) || isPublicBook;
    this.meta.updateTag({ name: 'robots', content: isPublicPage ? 'index,follow' : 'noindex,follow' });

    if (view) {
      this.meta.updateTag({ property: 'og:url', content: `${view.location.origin}${path}` });
      let canonical = this.document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
      if (!canonical) {
        canonical = this.document.createElement('link');
        canonical.setAttribute('rel', 'canonical');
        this.document.head.appendChild(canonical);
      }
      canonical.setAttribute('href', `${view.location.origin}${path}`);
    }
  }
}
