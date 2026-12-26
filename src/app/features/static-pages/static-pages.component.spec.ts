import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { StaticPagesComponent, StaticPageKey } from './static-pages.component';

function render(page: StaticPageKey): HTMLElement {
  TestBed.configureTestingModule({
    imports: [StaticPagesComponent],
    providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { data: { staticPage: page }, paramMap: convertToParamMap({}) } } },
    ],
  });
  const fixture = TestBed.createComponent(StaticPagesComponent);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('StaticPagesComponent (rows 28, 81, 132)', () => {
  it('renders the hours table from the shared library info', () => {
    const host = render('hours');
    expect(host.querySelector('h1')?.textContent).toContain('ساعات کاری');
    expect(host.querySelector('.hours-table')?.textContent).toContain('شنبه تا چهارشنبه');
    expect(host.querySelector('a[href^="mailto:"]')).not.toBeNull();
  });

  it('renders the privacy statement with the cookie explanation', () => {
    const host = render('privacy');
    const text = host.textContent ?? '';
    expect(text).toContain('حریم خصوصی');
    expect(text).toContain('کوکی');
    expect(text).toContain('تنظیمات کوکی');
  });

  it('renders the accessibility statement', () => {
    const host = render('accessibility');
    expect(host.querySelector('h1')?.textContent).toContain('دسترس‌پذیری');
    expect(host.textContent).toContain('پرش به محتوای اصلی');
  });

  it('renders FAQ entries with links to catalog and recovery', () => {
    const host = render('faq');
    const hrefs = [...host.querySelectorAll('a')].map(a => a.getAttribute('href'));
    expect(hrefs.some(href => href?.includes('/catalog'))).toBe(true);
    expect(hrefs.some(href => href?.includes('/forgot-password'))).toBe(true);
  });
});
