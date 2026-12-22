import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, ParamMap } from '@angular/router';
import { HttpTestingController } from '@angular/common/http/testing';
import { BehaviorSubject } from 'rxjs';

import { SearchComponent } from './search.component';
import { provideTestProviders } from '../../testing/test-providers';
import { environment } from '../../../environments/environment';

describe('SearchComponent', () => {
  let component: SearchComponent;
  let fixture: ComponentFixture<SearchComponent>;
  let params: BehaviorSubject<ParamMap>;
  let httpMock: HttpTestingController;

  async function setup(initialQuery: Record<string, string>): Promise<void> {
    params = new BehaviorSubject(convertToParamMap(initialQuery));
    await TestBed.configureTestingModule({
      imports: [SearchComponent],
      providers: [
        ...provideTestProviders(),
        { provide: ActivatedRoute, useValue: { queryParamMap: params } },
      ],
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
  }

  afterEach(() => {
    httpMock?.verify();
  });

  it('reads q from the URL on load and runs the search immediately', async () => {
    await setup({ q: 'بوف کور' });
    fixture = TestBed.createComponent(SearchComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.query).toBe('بوف کور');
    expect(component.loading).toBe(true);

    const req = httpMock.expectOne(
      (r) => r.url === `${environment.apiUrl}/search` && r.params.get('q') === 'بوف کور',
    );
    expect(req.request.params.get('size')).toBe('10');
    req.flush({ books: [{ id: 2, title: 'بوف کور', author: 'هدایت' }], people: [] });
    expect(component.loading).toBe(false);
    expect(component.result?.books.length).toBe(1);
  });

  it('re-runs the search when q changes while the page is open (e.g. new header submit)', async () => {
    await setup({});
    fixture = TestBed.createComponent(SearchComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.query).toBe('');

    params.next(convertToParamMap({ q: 'شازده احتجاب' }));
    fixture.detectChanges();

    expect(component.query).toBe('شازده احتجاب');
    const req = httpMock.expectOne(
      (r) => r.url === `${environment.apiUrl}/search` && r.params.get('q') === 'شازده احتجاب',
    );
    req.flush({ books: [], people: [] });
    expect(component.result?.books).toEqual([]);
  });

  it('puts the submitted query into the URL with replaceUrl', async () => {
    await setup({});
    fixture = TestBed.createComponent(SearchComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate');

    component.query = '  دیوان حافظ  ';
    component.search();

    expect(navigateSpy).toHaveBeenCalledWith(['/search'], { queryParams: { q: 'دیوان حافظ' }, replaceUrl: true });
    const req = httpMock.expectOne(
      (r) => r.url === `${environment.apiUrl}/search` && r.params.get('q') === 'دیوان حافظ',
    );
    req.flush({ books: [], people: [] });
  });

  it('keeps the same URL for a retry of the already-applied query', async () => {
    await setup({ q: 'کلیدر' });
    fixture = TestBed.createComponent(SearchComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    httpMock.expectOne((r) => r.url === `${environment.apiUrl}/search`)
      .flush({ books: [], people: [] }, { status: 500, statusText: 'Server Error' });

    expect(component.error).not.toBe('');
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate');

    component.search();

    expect(navigateSpy).not.toHaveBeenCalled();
    httpMock.expectOne((r) => r.url === `${environment.apiUrl}/search` && r.params.get('q') === 'کلیدر')
      .flush({ books: [], people: [] });
    expect(component.error).toBe('');
  });

  it('asks for a query when the box is empty and clears q from the URL', async () => {
    await setup({});
    fixture = TestBed.createComponent(SearchComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate');

    component.search();

    expect(component.error).toBe('عبارت جست‌وجو را وارد کنید.');
    expect(navigateSpy).toHaveBeenCalledWith(['/search'], { replaceUrl: true });
    expect(component.loading).toBe(false);
  });
});
