import { DOCUMENT, DestroyRef, Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';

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
