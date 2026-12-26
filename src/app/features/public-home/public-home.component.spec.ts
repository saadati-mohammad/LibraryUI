import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { PublicBook } from '../../core/model/public-catalog.model';
import { PublicCatalogService } from '../../core/service/public-catalog.service';
import { PublicHomeComponent } from './public-home.component';

const book = (id: number, overrides: Partial<PublicBook> = {}): PublicBook => ({
  id, title: `کتاب ${id}`, author: 'نویسنده', publisher: null, isbn13: null, summary: null,
  description: null, subject: 'ادبیات', publicationDate: null, pageCount: null,
  language: null, edition: null, copyCount: 1, hasCover: true, ...overrides,
});

function page(content: PublicBook[], totalElements = content.length) {
  return { content, totalElements, totalPages: 1, number: 0, size: 12 };
}

describe('PublicHomeComponent (row 133)', () => {
  function setup(listImpl: (options: Record<string, unknown>) => unknown) {
    const catalog = {
      list: (options: Record<string, unknown> = {}) => listImpl(options),
      categories: () => of([{ name: 'ادبیات', titleCount: 3 }]),
      coverUrl: (id: number) => `/cover/${id}`,
    };
    TestBed.configureTestingModule({
      imports: [PublicHomeComponent],
      providers: [provideRouter([]), { provide: PublicCatalogService, useValue: catalog }],
    });
    const fixture = TestBed.createComponent(PublicHomeComponent);
    fixture.detectChanges();
    return { fixture, host: fixture.nativeElement as HTMLElement, router: TestBed.inject(Router) };
  }

  it('renders the live stats bar and the newest carousel with paging buttons', () => {
    const { host } = setup(() => of(page([book(1), book(2)], 42)));
    expect(host.querySelector('.stats-bar')?.textContent).toContain('۴۲');
    expect(host.querySelector('.stats-bar')?.textContent).toContain('امروز:');
    expect(host.querySelector('#newest-carousel-track')?.getAttribute('role')).toBe('region');
    expect(host.querySelectorAll('.carousel-btn').length).toBe(2);
    expect(host.querySelectorAll('.book-card').length).toBe(2);
  });

  it('swipes the newest carousel with pointer gestures (row 133)', () => {
    const { fixture, host } = setup(() => of(page([book(1), book(2), book(3)])));
    const component = fixture.componentInstance;
    const scroll = vi.spyOn(component, 'scrollNewest').mockImplementation(() => undefined);
    const track = host.querySelector('#newest-carousel-track')!;
    const pointer = (type: string, clientX: number): void => {
      const event = new Event(type, { bubbles: true });
      Object.defineProperty(event, 'clientX', { value: clientX });
      Object.defineProperty(event, 'target', { value: track });
      track.dispatchEvent(event);
    };
    // Swipe left → next, swipe right → previous, short drag → nothing.
    pointer('pointerdown', 200);
    pointer('pointerup', 120);
    expect(scroll).toHaveBeenCalledWith(1);
    pointer('pointerdown', 100);
    pointer('pointerup', 180);
    expect(scroll).toHaveBeenCalledWith(-1);
    scroll.mockClear();
    pointer('pointerdown', 100);
    pointer('pointerup', 110);
    expect(scroll).not.toHaveBeenCalled();
  });

  it('offers a search scope selector and forwards the scope to the catalog', () => {
    const { fixture, router } = setup(() => of(page([book(1)])));
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    expect(fixture.nativeElement.querySelector('select#home-scope')).not.toBeNull();

    fixture.componentInstance.scope.set('isbn');
    fixture.componentInstance.search('9780306406157');
    expect(navigate).toHaveBeenCalledWith(['/catalog'], { queryParams: { q: '9780306406157', scope: 'isbn' } });
  });

  it('shows the welcome panel instead of a spinner when the library is empty', () => {
    const { host } = setup(() => of(page([], 0)));
    expect(host.querySelector('.welcome-empty')?.textContent).toContain('به کتابخانهٔ تازه خوش آمدید');
    expect(host.querySelector('#newest-carousel-track')).toBeNull();
  });

  it('renders category cover collages from subject queries', () => {
    const { host } = setup((options) => options['subject']
      ? of(page([book(7), book(8, { hasCover: false })]))
      : of(page([book(1)])));
    const collage = host.querySelector('.collage');
    expect(collage?.querySelectorAll('img').length).toBe(1);
    expect(collage?.querySelector('img')?.getAttribute('src')).toBe('/cover/7');
  });
});
