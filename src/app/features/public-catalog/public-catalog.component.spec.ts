import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { PublicCatalogComponent } from './public-catalog.component';
import { PublicCatalogService } from '../../core/service/public-catalog.service';

describe('PublicCatalogComponent', () => {
  let fixture: ComponentFixture<PublicCatalogComponent>;
  let component: PublicCatalogComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PublicCatalogComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: of(convertToParamMap({})), snapshot: { queryParams: {} } },
        },
        {
          provide: PublicCatalogService,
          useValue: {
            list: vi.fn().mockReturnValue(of({
              content: [{ id: 1, title: 'کتاب نمونه', author: 'نویسنده', subject: null, publicationDate: null, hasCover: false }],
              number: 0, totalPages: 1, totalElements: 1, size: 20,
            })),
            categories: vi.fn().mockReturnValue(of([])),
            coverUrl: vi.fn().mockReturnValue(''),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(PublicCatalogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    fixture.detectChanges(); // second pass: the sync load() finished during the first
  });
  afterEach(() => fixture.destroy());

  it('row 77: suggests titles while typing after a short debounce', fakeAsync(() => {
    component.onSearchInput('شازده');
    tick(300);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const panel = el.querySelector('.suggest-panel');
    expect(panel).toBeTruthy();
    const option = [...el.querySelectorAll('.suggest-item')].find(item => item.textContent?.includes('کتاب نمونه'));
    expect(option).toBeTruthy();
    (option as HTMLElement).click();
    fixture.detectChanges();
    expect(component.recentSearches()).toContain('کتاب نمونه');
    expect(el.querySelector('.suggest-panel')).toBeNull();
  }));

  it('row 77: keeps recent searches for the next visit', fakeAsync(() => {
    component.submitSearch('ادبیات');
    expect(component.recentSearches()).toContain('ادبیات');
    component.suggestTerm.set('');
    component.showSuggestions.set(true);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const recent = [...el.querySelectorAll('.suggest-item')].find(item => item.textContent?.includes('ادبیات'));
    expect(recent).toBeTruthy();
    tick(200);
  }));

  it('row 121: pagination bounds are explained next to the disabled controls', () => {
    const el = fixture.nativeElement as HTMLElement;
    const nav = el.querySelector('nav.pagination')!;
    expect(nav).toBeTruthy();
    const [prev, next] = [...nav.querySelectorAll('button')] as HTMLButtonElement[];
    expect(prev.disabled).toBe(true);
    expect(prev.getAttribute('aria-label')).toContain('اولین صفحه');
    expect(next.disabled).toBe(true);
    expect(next.getAttribute('aria-label')).toContain('آخرین صفحه');
    expect(el.textContent).toContain('به اولین یا آخرین صفحهٔ نتایج رسیده‌اید');
  });
});
