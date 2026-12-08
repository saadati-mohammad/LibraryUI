import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, Subject } from 'rxjs';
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
});
