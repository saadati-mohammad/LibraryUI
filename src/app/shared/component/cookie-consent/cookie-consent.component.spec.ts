import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { COOKIE_CONSENT_KEY, CookieConsentComponent } from './cookie-consent.component';

describe('CookieConsentComponent (row 132)', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [CookieConsentComponent],
      providers: [provideRouter([])],
    });
  });

  it('shows the banner when no choice is stored and persists "all"', () => {
    const fixture = TestBed.createComponent(CookieConsentComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.cookie-banner')).not.toBeNull();

    fixture.componentInstance.choose('all');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.cookie-banner')).toBeNull();
    expect(JSON.parse(localStorage.getItem(COOKIE_CONSENT_KEY) ?? '{}')).toMatchObject({ choice: 'all' });
  });

  it('stays hidden when a choice already exists and can be reopened', () => {
    localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify({ choice: 'essential', savedAt: '2026-01-01T00:00:00.000Z' }));
    const fixture = TestBed.createComponent(CookieConsentComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.cookie-banner')).toBeNull();

    fixture.componentInstance.reopen();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.cookie-banner')).not.toBeNull();
  });
});
