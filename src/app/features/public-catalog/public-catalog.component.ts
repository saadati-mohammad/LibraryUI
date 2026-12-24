import { ChangeDetectionStrategy, Component, OnInit, inject, signal, DestroyRef } from '@angular/core';
import { Subscription } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Meta, Title } from '@angular/platform-browser';
import { normalizePersianSearch } from '../../core/util/persian-text.util';
import { coverColor } from '../../core/util/cover-color.util';
import { PublicBook, PublicCategory } from '../../core/model/public-catalog.model';
import { PublicCatalogService } from '../../core/service/public-catalog.service';
import { PublicNavComponent } from '../../shared/component/public-nav/public-nav.component';

@Component({
  selector: 'app-public-catalog', imports: [RouterLink, PublicNavComponent],
  templateUrl: './public-catalog.component.html', styleUrl: './public-catalog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicCatalogComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private loadSubscription?: Subscription;
  private readonly service = inject(PublicCatalogService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  readonly books = signal<PublicBook[]>([]);
  readonly view = signal<'grid' | 'list'>('grid');
  readonly failedCovers = signal<Set<number>>(new Set());
  readonly categories = signal<PublicCategory[]>([]);
  readonly query = signal('');
  readonly subject = signal('');
  readonly sort = signal('id,desc');
  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly loading = signal(true);
  readonly error = signal(false);

  ngOnInit(): void {
    this.title.setTitle('فهرست کتاب‌ها | کتابخانه');
    this.meta.updateTag({ name: 'description', content: 'جست‌وجو و مرور کتاب‌های ثبت‌شده در فهرست کتابخانه.' });
    this.service.categories().subscribe({ next: items => this.categories.set(items), error: () => undefined });
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.query.set(params.get('q') ?? '');
      this.subject.set(params.get('subject') ?? '');
      const page = Number(params.get('page') ?? 0);
      this.page.set(Number.isSafeInteger(page) && page >= 0 ? page : 0);
      const sort = params.get('sort') ?? 'id,desc';
      this.sort.set(['relevance', 'id,desc', 'title,asc', 'author,asc', 'publicationDate,desc'].includes(sort) ? sort : 'id,desc');
      this.load();
    });
  }

  submitSearch(query: string): void { this.navigate({ q: normalizePersianSearch(query) || null, page: null }); }
  chooseSubject(subject: string): void { this.navigate({ subject: subject || null, page: null }); }
  changeSort(sort: string): void { this.navigate({ sort, page: null }); }
  go(delta: number): void { this.navigate({ page: Math.max(0, this.page() + delta) }); }
  retry(): void { this.load(); }
  clearFilters(): void { this.router.navigate([], { relativeTo: this.route, queryParams: { q: null, subject: null, page: null, sort: null }, queryParamsHandling: 'merge' }); }
  markCoverFailed(id: number): void { this.failedCovers.update(ids => new Set([...ids, id])); }
  readonly coverColor = coverColor;
  initials(title: string): string { return (title.trim().split(/\s+/u).filter(Boolean).slice(0, 2).map(word => Array.from(word)[0]).join('') || 'ک'); }
  cover(id: number): string { return this.service.coverUrl(id); }

  private navigate(queryParams: Record<string, string | number | null>): void {
    this.router.navigate([], { relativeTo: this.route, queryParams, queryParamsHandling: 'merge' });
  }
  private load(): void {
    this.loadSubscription?.unsubscribe();
    this.loading.set(true); this.error.set(false);
    this.loadSubscription = this.service.list({ q: this.query(), subject: this.subject(), page: this.page(), sort: this.sort() })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: result => { this.books.set(result.content); this.totalPages.set(result.totalPages); this.totalElements.set(result.totalElements); this.loading.set(false); },
        error: () => { this.error.set(true); this.loading.set(false); } });
  }
}
