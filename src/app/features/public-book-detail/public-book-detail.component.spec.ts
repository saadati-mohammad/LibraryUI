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
      { provide: PublicCatalogService, useValue: { get: (id: number) => id === 1 ? first : second, coverUrl: () => '' } },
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
      { provide: PublicCatalogService, useValue: { get, coverUrl: () => '' } },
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
