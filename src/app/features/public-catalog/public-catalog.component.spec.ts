import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { PublicCatalogComponent } from './public-catalog.component';
import { PublicCatalogService } from '../../core/service/public-catalog.service';

describe('PublicCatalogComponent', () => {
  let fixture: ComponentFixture<PublicCatalogComponent>;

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
    fixture.detectChanges();
    fixture.detectChanges(); // second pass: the sync load() finished during the first
  });
  afterEach(() => fixture.destroy());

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
