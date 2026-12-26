import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { PublicCatalogService } from '../../core/service/public-catalog.service';
import { PublicBook } from '../../core/model/public-catalog.model';
import { PublicBookDetailComponent } from './public-book-detail.component';

describe('public book detail navigation', () => {
  it('ignores an earlier response after navigating to a new book', () => {
    const params = new BehaviorSubject(convertToParamMap({ id: '1' }));
    const first = new Subject<PublicBook>(); const second = new Subject<PublicBook>();
    TestBed.configureTestingModule({ imports: [PublicBookDetailComponent], providers: [
      provideHttpClient(), provideRouter([]), { provide: ActivatedRoute, useValue: { paramMap: params } },
      { provide: PublicCatalogService, useValue: { get: (id: number) => id === 1 ? first : second, coverUrl: () => '', list: () => of({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 12 }) } },
    ] });
    const fixture = TestBed.createComponent(PublicBookDetailComponent); fixture.detectChanges();
    params.next(convertToParamMap({ id: '2' }));
    second.next({ id: 2, title: 'کتاب دوم', author: 'نویسنده' } as PublicBook);
    first.next({ id: 1, title: 'کتاب اول', author: 'نویسنده' } as PublicBook);
    expect(fixture.componentInstance.book()?.title).toBe('کتاب دوم');
    fixture.destroy();
  });
  it('offers a retry on network errors rather than reporting a missing book', () => {
    const params = new BehaviorSubject(convertToParamMap({ id: '1' }));
    const get = vi.fn().mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 503 })))
      .mockReturnValue(of({ id: 1, title: 'کتاب', author: 'نویسنده' } as PublicBook));
    TestBed.configureTestingModule({ imports: [PublicBookDetailComponent], providers: [
      provideHttpClient(), provideRouter([]), { provide: ActivatedRoute, useValue: { paramMap: params } },
      { provide: PublicCatalogService, useValue: { get, coverUrl: () => '', list: () => of({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 12 }) } },
    ] });
    const fixture = TestBed.createComponent(PublicBookDetailComponent); fixture.detectChanges();
    expect(fixture.componentInstance.error()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('تلاش دوباره');
    fixture.componentInstance.retry(); fixture.detectChanges();
    expect(fixture.componentInstance.error()).toBe(false);
    expect(fixture.componentInstance.book()?.title).toBe('کتاب');
    fixture.destroy();
  });

});

describe('public book detail extras (row 135)', () => {
  const BOOK = {
    id: 7, title: 'شازده کوچولو', author: 'آنتوان دو سنت‌اگزوپری', publisher: 'نشر نگاه',
    isbn13: '978-600-8080-10-0', summary: 'خلاصه', description: null, subject: 'داستان',
    publicationDate: '1402-05-01', pageCount: 120, language: 'فارسی', edition: 'اول',
    copyCount: 2, hasCover: false,
  } as PublicBook;

  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let clipboard: { writeText: ReturnType<typeof vi.fn> };

  async function createFixture(): Promise<TestBedConfigured> {
    params = new BehaviorSubject(convertToParamMap({ id: '7' }));
    clipboard = { writeText: vi.fn().mockResolvedValue(undefined) };
    Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true });
    await TestBed.configureTestingModule({
      imports: [PublicBookDetailComponent],
      providers: [
        provideHttpClient(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: params } },
        { provide: PublicCatalogService, useValue: { get: () => of(BOOK), coverUrl: () => '', list: () => of({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 12 }) } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(PublicBookDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture as never;
  }

  type TestBedConfigured = ReturnType<typeof TestBed.createComponent<PublicBookDetailComponent>>;

  it('opens and closes the cover zoom (button, backdrop and Escape)', async () => {
    const fixture = await createFixture();
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('.cover-zoom-btn') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('.cover-zoom')).toBeTruthy();
    // backdrop click (target === currentTarget) closes it
    const backdrop = el.querySelector('.cover-zoom') as HTMLElement;
    backdrop.click();
    fixture.detectChanges();
    expect(el.querySelector('.cover-zoom')).toBeNull();
    // reopen, then Escape on the dialog closes it
    (el.querySelector('.cover-zoom-btn') as HTMLButtonElement).click();
    fixture.detectChanges();
    const dialog = el.querySelector('.cover-zoom') as HTMLElement;
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(el.querySelector('.cover-zoom')).toBeNull();
    fixture.destroy();
  });

  it('publishes schema.org/Book JSON-LD and removes it on destroy', async () => {
    const fixture = await createFixture();
    const script = document.querySelector('script[data-book-jsonld]');
    expect(script).toBeTruthy();
    const data = JSON.parse(script!.textContent ?? '{}') as Record<string, unknown>;
    expect(data['@type']).toBe('Book');
    expect(data['name']).toBe('شازده کوچولو');
    expect(data['isbn']).toBe('978-600-8080-10-0');
    expect((data['author'] as { name: string }).name).toContain('آنتوان');
    fixture.destroy();
    expect(document.querySelector('script[data-book-jsonld]')).toBeNull();
  });

  it('exports APA and BibTeX citations', async () => {
    const fixture = await createFixture();
    await fixture.componentInstance.copyCitation(BOOK);
    const apa = clipboard.writeText.mock.calls.at(-1)?.[0] as string;
    expect(apa).toContain('(1402)'.replace('1402', '1402')); // year slice from publicationDate
    expect(apa).toContain('شازده کوچولو');
    await fixture.componentInstance.copyBibtex(BOOK);
    const bibtex = clipboard.writeText.mock.calls.at(-1)?.[0] as string;
    expect(bibtex.startsWith('@book{')).toBe(true);
    expect(bibtex).toContain('title={شازده کوچولو}');
    expect(bibtex).toContain('year={1402}');
    expect(bibtex).toContain('isbn={978-600-8080-10-0}');
    fixture.destroy();
  });

  it('shares through the Web Share API when available', async () => {
    const fixture = await createFixture();
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    try {
      await fixture.componentInstance.share(BOOK);
      expect(share).toHaveBeenCalledTimes(1);
      const payload = share.mock.calls[0][0] as { url: string };
      expect(payload.url).toContain('/books/7');
    } finally {
      Reflect.deleteProperty(navigator, 'share');
    }
    fixture.destroy();
  });

  it('renders the sticky mobile CTA with the reserve action', async () => {
    const fixture = await createFixture();
    const el = fixture.nativeElement as HTMLElement;
    const sticky = el.querySelector('.sticky-cta') as HTMLElement;
    expect(sticky).toBeTruthy();
    // Not authenticated → login link with returnUrl back to the reserve action.
    expect(sticky.querySelector('a[href*="/login"]')).toBeTruthy();
    fixture.destroy();
  });
});
