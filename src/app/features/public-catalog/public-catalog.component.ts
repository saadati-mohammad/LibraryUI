import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, PLATFORM_ID, inject, signal, DestroyRef } from '@angular/core';
import { Subject, Subscription, catchError, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, map, switchMap } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Meta, Title } from '@angular/platform-browser';
import { formatFaNumber, normalizePersianSearch } from '../../core/util/persian-text.util';
import { PublicBook, PublicCategory } from '../../core/model/public-catalog.model';
import { PublicCatalogService } from '../../core/service/public-catalog.service';
import { CanonicalUrlService } from '../../core/service/canonical-url.service';
import { PublicNavComponent } from '../../shared/component/public-nav/public-nav.component';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { BookCoverComponent } from '../../shared/component/book-cover/book-cover.component';
import { EmptyStateComponent } from '../../shared/component/empty-state/empty-state.component';
import { PaginationComponent } from '../../shared/component/pagination/pagination.component';
import { LoadingStateComponent } from '../../shared/component/loading-state/loading-state.component';
import { SelectComponent } from '../../ui/select/select.component';

@Component({
  selector: 'app-public-catalog', imports: [RouterLink, PublicNavComponent, InlineAlertComponent, BookCoverComponent, EmptyStateComponent, PaginationComponent, LoadingStateComponent, SelectComponent],
  templateUrl: './public-catalog.component.html', styleUrl: './public-catalog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicCatalogComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private loadSubscription?: Subscription;
  private readonly service = inject(PublicCatalogService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly canonical = inject(CanonicalUrlService);
  readonly books = signal<PublicBook[]>([]);
  readonly view = signal<'grid' | 'list'>('grid');
  readonly categories = signal<PublicCategory[]>([]);
  readonly query = signal('');
  readonly subject = signal('');
  readonly sort = signal('id,desc');
  /** True once a response actually carries loan counts, enabling the popularity sort (row 134). */
  readonly popularityAvailable = signal(false);
  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly loading = signal(true);
  readonly error = signal(false);
  /** ردیف ۷۷ — پیشنهاد فوری هنگام تایپ و جست‌جوهای اخیر. */
  readonly suggestions = signal<PublicBook[]>([]);
  readonly recentSearches = signal<string[]>([]);
  readonly showSuggestions = signal(false);
  readonly suggestTerm = signal('');
  private readonly suggestTerms = new Subject<string>();
  private static readonly RECENT_KEY = 'library.catalog.recent';

  ngOnInit(): void {
    this.title.setTitle('فهرست کتاب‌ها | کتابخانه');
    this.canonical.set('/catalog');
    const description = 'جست‌وجو و مرور کتاب‌های ثبت‌شده در فهرست کتابخانه.';
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ property: 'og:title', content: 'فهرست کتاب‌ها | کتابخانه' });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({ name: 'robots', content: 'index,follow' });
    this.recentSearches.set(this.readRecentSearches());
    this.suggestTerms.pipe(
      debounceTime(250),
      distinctUntilChanged(),
      switchMap(term => term.trim().length < 2
        ? of(null)
        : this.service.list({ q: term, page: 0 }).pipe(
            map(page => page.content),
            catchError(() => of(null)),
          )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(content => this.suggestions.set((content ?? []).slice(0, 5)));
    this.meta.updateTag({ name: 'description', content: 'جست‌وجو و مرور کتاب‌های ثبت‌شده در فهرست کتابخانه.' });
    this.service.categories().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: items => this.categories.set(items), error: () => undefined });
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.query.set(params.get('q') ?? '');
      this.subject.set(params.get('subject') ?? '');
      const page = Number(params.get('page') ?? 0);
      this.page.set(Number.isSafeInteger(page) && page >= 0 ? page : 0);
      const sort = params.get('sort') ?? 'id,desc';
      this.sort.set(['relevance', 'id,desc', 'title,asc', 'author,asc', 'publicationDate,desc', 'loanCount,desc'].includes(sort) ? sort : 'id,desc');
      this.load();
    });
  }

  submitSearch(query: string): void {
    this.rememberSearch(query);
    this.showSuggestions.set(false);
    const normalized = normalizePersianSearch(query);
    // The public API currently searches all public discovery fields as one query.
    this.navigate({ q: normalized || null, page: null });
  }
  /** Row 76: «۲ از ۳ موجود» when the projection sends availability, otherwise the plain copy count. */
  availabilityLabel(book: PublicBook): string {
    if (book.availableCopies != null && book.copyCount != null) {
      return `${formatFaNumber(book.availableCopies)} از ${formatFaNumber(book.copyCount)} موجود`;
    }
    return book.copyCount != null ? `${formatFaNumber(book.copyCount)} نسخه` : '';
  }
  onSearchInput(value: string): void {
    this.suggestTerm.set(value);
    this.showSuggestions.set(true);
    this.suggestTerms.next(value);
  }
  chooseSuggestion(term: string): void {
    this.submitSearch(term);
  }
  hideSuggestions(): void {
    // a short window lets a click on an option land before the panel closes
    setTimeout(() => this.showSuggestions.set(false), 150);
  }
  private rememberSearch(term: string): void {
    if (!this.isBrowser) return;
    const value = term.trim();
    if (!value) return;
    const next = [value, ...this.recentSearches().filter(item => item !== value)].slice(0, 5);
    this.recentSearches.set(next);
    try { localStorage.setItem(PublicCatalogComponent.RECENT_KEY, JSON.stringify(next)); } catch { /* storage may be blocked */ }
  }
  private readRecentSearches(): string[] {
    if (!this.isBrowser) return [];
    try {
      const parsed = JSON.parse(localStorage.getItem(PublicCatalogComponent.RECENT_KEY) ?? '[]') as unknown;
      return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string').slice(0, 5) : [];
    } catch { return []; }
  }
  chooseSubject(subject: string): void { this.navigate({ subject: subject || null, page: null }); }
  changeSort(sort: string): void { this.navigate({ sort, page: null }); }
  go(delta: number): void { this.goToPage(Math.max(0, Math.min(this.totalPages() - 1, this.page() + delta))); }
  goToPage(page: number): void {
    if (!Number.isSafeInteger(page) || page < 0 || page >= this.totalPages()) return;
    this.navigate({ page });
  }
  retry(): void { this.load(); }
  clearFilters(): void { this.router.navigate([], { relativeTo: this.route, queryParams: { q: null, subject: null, page: null, sort: null, scope: null }, queryParamsHandling: 'merge' }); }
  cover(id: number): string { return this.service.coverUrl(id); }

  private navigate(queryParams: Record<string, string | number | null>): void {
    this.router.navigate([], { relativeTo: this.route, queryParams, queryParamsHandling: 'merge' });
  }
  private load(): void {
    this.loadSubscription?.unsubscribe();
    this.loading.set(true); this.error.set(false);
    this.loadSubscription = this.service.list({ q: this.query(), subject: this.subject(), page: this.page(), sort: this.sort() })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: result => { this.books.set(result.content); this.totalPages.set(result.totalPages); this.totalElements.set(result.totalElements); this.loading.set(false); if (!this.popularityAvailable() && result.content.some(book => typeof book.loanCount === 'number')) this.popularityAvailable.set(true); },
        error: () => { this.error.set(true); this.loading.set(false); } });
  }
}
