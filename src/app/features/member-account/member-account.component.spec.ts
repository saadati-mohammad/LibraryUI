import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MemberAccountComponent } from './member-account.component';
import { environment } from '../../../environments/environment';

describe('MemberAccountComponent loan pagination', () => {
  let fixture: ComponentFixture<MemberAccountComponent>;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/account`;
  const page = (number: number, title: string) => ({
    content: [{ id: number + 1, title, author: 'نویسنده', loanDate: '2026-01-01', dueDate: '2026-02-01', returnDate: null, status: 'ON_LOAN' }],
    number, totalPages: 2, totalElements: 26, size: 25,
  });
  const loansRequest = (number: number) => http.expectOne(request =>
    request.url === `${url}/loans` && request.params.get('page') === String(number) && request.params.get('size') === '25');

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [MemberAccountComponent], providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MemberAccountComponent);
    fixture.detectChanges();
    http.expectOne(`${url}/me`).flush({ firstName: 'عضو', lastName: 'آزمایشی', email: 'a@example.test', active: true });
    http.expectOne(`${url}/reservations`).flush([]);
  });
  afterEach(() => { http.verify(); fixture.destroy(); });

  it('shows the real total and navigates to the next page without overlapping requests', () => {
    loansRequest(0).flush(page(0, 'کتاب اول'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('تعداد کل: 26');
    fixture.componentInstance.loadLoans(1);
    fixture.componentInstance.loadLoans(1);
    loansRequest(1).flush(page(1, 'کتاب دوم'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('کتاب دوم');
    expect(fixture.nativeElement.textContent).toContain('صفحهٔ 2 از 2');
    expect(fixture.nativeElement.textContent).not.toContain('کتاب اول');
  });

  it('keeps a failure distinct from an empty list and retries the requested page', () => {
    loansRequest(0).flush(page(0, 'کتاب اول'));
    fixture.componentInstance.loadLoans(1);
    loansRequest(1).flush({}, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('فهرست امانت‌ها دریافت نشد');
    expect(fixture.nativeElement.textContent).not.toContain('هنوز امانتی');
    const retry = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(button => button.textContent?.includes('تلاش دوباره'));
    expect(retry).toBeDefined();
    retry!.click();
    loansRequest(1).flush(page(1, 'کتاب دوم'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('کتاب دوم');
  });
});
