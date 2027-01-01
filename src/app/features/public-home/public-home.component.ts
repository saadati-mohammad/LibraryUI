import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Meta, Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { PublicBook, PublicCategory } from '../../core/model/public-catalog.model';
import { PublicCatalogService } from '../../core/service/public-catalog.service';
import { CanonicalUrlService } from '../../core/service/canonical-url.service';
import { LIBRARY_INFO } from '../../core/config/library-info';
import { formatFaNumber } from '../../core/util/persian-text.util';
import { PublicNavComponent } from '../../shared/component/public-nav/public-nav.component';
import { BookCoverComponent } from '../../shared/component/book-cover/book-cover.component';
import { LoadingStateComponent } from '../../shared/component/loading-state/loading-state.component';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-public-home',
  imports: [RouterLink, PublicNavComponent, BookCoverComponent, LoadingStateComponent],
  templateUrl: './public-home.component.html',
  styleUrl: './public-home.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicHomeComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly catalog = inject(PublicCatalogService);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly canonical = inject(CanonicalUrlService);

  private booksRequest?: Subscription;
  private popularBooksRequest?: Subscription;
  private categoriesRequest?: Subscription;
  private categoryCoverRequests?: Subscription;

  readonly info = LIBRARY_INFO;
  readonly totalTitles = signal<number | null>(null);
  readonly categoryTotal = signal(0);
  /** Up to three cover ids per category for the collage cards (row 133). */
  readonly categoryCovers = signal<Record<string, number[]>>({});
  readonly books = signal<PublicBook[]>([]);
  readonly popularBooks = signal<PublicBook[]>([]);
  readonly popularLoading = signal(false);
  readonly popularFailed = signal(false);
  readonly categories = signal<PublicCategory[]>([]);
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly categoriesLoading = signal(true);
  readonly categoriesFailed = signal(false);

  ngOnInit(): void {
    this.title.setTitle('کتابخانه | کشف کتاب‌های تازه');
    this.canonical.set('/');
    const description = 'در فهرست کتابخانه جست‌وجو کنید، موضوع‌های گوناگون را ببینید و کتاب بعدی‌تان را پیدا کنید.';
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ property: 'og:title', content: 'کتابخانه | کشف کتاب‌های تازه' });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({ name: 'robots', content: 'index,follow' });
    this.loadBooks();
    this.loadPopularBooks();
    this.loadCategories();
  }

  retryBooks(): void { this.loadBooks(); }

  /** Show popularity only when the public projection actually supplies real loan counts. */
  retryPopularBooks(): void { this.loadPopularBooks(); }

  private loadPopularBooks(): void {
    this.popularBooksRequest?.unsubscribe();
    this.popularLoading.set(true);
    this.popularFailed.set(false);
    this.popularBooksRequest = this.catalog.list({ page: 0, size: 6, sort: 'loanCount,desc' })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: page => {
          const ranked = page.content
            .filter(book => typeof book.loanCount === 'number' && book.loanCount > 0)
            .sort((a, b) => (b.loanCount ?? 0) - (a.loanCount ?? 0))
            .slice(0, 4);
          this.popularBooks.set(ranked);
          this.popularLoading.set(false);
        },
        error: () => {
          this.popularFailed.set(true);
          this.popularLoading.set(false);
        },
      });
  }

  private loadBooks(): void {
    this.booksRequest?.unsubscribe();
    this.loading.set(true);
    this.failed.set(false);
    this.booksRequest = this.catalog.list({ page: 0, sort: 'id,desc' })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => { this.books.set(page.content); this.totalTitles.set(page.totalElements); this.loading.set(false); },
      error: () => { this.failed.set(true); this.loading.set(false); },
    });
  }

  /** Library opening hours use Tehran's local weekday, independent of the visitor's device timezone. */
  readonly todayHours = (() => {
    const weekday = new Intl.DateTimeFormat('fa-IR', {
      weekday: 'long',
      timeZone: 'Asia/Tehran',
    }).format(new Date());
    if (weekday === 'جمعه') return LIBRARY_INFO.hours[2].value;
    if (weekday === 'پنجشنبه') return LIBRARY_INFO.hours[1].value;
    return LIBRARY_INFO.hours[0].value;
  })();

  readonly formatNumber = (value: number): string => formatFaNumber(value);

  /** Carousel paging (row 133): in RTL, «next» moves scrollLeft toward the inline end. */
  scrollNewest(direction: 1 | -1): void {
    const track = document.getElementById('newest-carousel-track');
    if (!track) return;
    const card = track.querySelector<HTMLElement>('.book-card');
    const step = card ? card.offsetWidth + 20 : 300;
    track.scrollBy({ left: -direction * step, behavior: 'smooth' });
  }

  /** Row 133: touch/pointer swipe on the newest-books track (content follows the finger). */
  private carouselSwipeStartX: number | null = null;

  onCarouselPointerDown(event: PointerEvent): void {
    if ((event.target as HTMLElement).closest('a,button,input,select,textarea')) return;
    this.carouselSwipeStartX = event.clientX;
  }

  onCarouselPointerUp(event: PointerEvent): void {
    const startX = this.carouselSwipeStartX;
    this.carouselSwipeStartX = null;
    if (startX === null) return;
    const delta = event.clientX - startX;
    if (delta <= -48) this.scrollNewest(1);
    else if (delta >= 48) this.scrollNewest(-1);
  }

  onCarouselKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowLeft') { this.scrollNewest(1); event.preventDefault(); }
    else if (event.key === 'ArrowRight') { this.scrollNewest(-1); event.preventDefault(); }
    else if (event.key === 'Home') { document.getElementById('newest-carousel-track')?.scrollTo({ left: 0, behavior: 'smooth' }); event.preventDefault(); }
  }

  retryCategories(): void { this.loadCategories(); }

  private loadCategories(): void {
    this.categoriesRequest?.unsubscribe();
    this.categoryCoverRequests?.unsubscribe();
    this.categoryCovers.set({});
    this.categoriesLoading.set(true);
    this.categoriesFailed.set(false);
    this.categoriesRequest = this.catalog.categories().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rows => {
        this.categoryTotal.set(rows.length);
        this.categories.set(rows.slice(0, 8));
        this.categoriesLoading.set(false);
        this.loadCategoryCovers(rows.slice(0, 6));
      },
      error: () => { this.categoriesFailed.set(true); this.categoriesLoading.set(false); },
    });
  }

  private loadCategoryCovers(rows: PublicCategory[]): void {
    this.categoryCoverRequests?.unsubscribe();
    const requests = new Subscription();
    this.categoryCoverRequests = requests;

    for (const category of rows) {
      const request = this.catalog.list({ subject: category.name, page: 0, size: 6 })
        .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: page => {
          const ids = page.content.filter(book => book.hasCover).slice(0, 3).map(book => book.id);
          if (ids.length) this.categoryCovers.update(current => ({ ...current, [category.name]: ids }));
        },
        error: () => undefined,
      });
      requests.add(request);
    }
  }

  search(query: string): void {
    const params: Record<string, string> = {};
    if (query.trim()) params['q'] = query.trim();
    this.router.navigate(['/catalog'], { queryParams: params });
  }

  cover(bookId: number): string { return this.catalog.coverUrl(bookId); }
}
