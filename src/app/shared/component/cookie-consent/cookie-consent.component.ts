import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, HostListener, PLATFORM_ID, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

export const COOKIE_CONSENT_KEY = 'library.cookie-consent';
export type CookieConsentChoice = 'all' | 'essential';

/**
 * Cookie-consent banner (row 132). The application itself only writes
 * first-party browser storage (theme, text size, camera choice, consent);
 * the banner records the visitor's choice locally and can be reopened from
 * the footer's «تنظیمات کوکی» button via the `library:cookie-consent:reopen`
 * window event.
 */
@Component({
  selector: 'app-cookie-consent',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visible()) {
      <section class="cookie-banner" role="region" aria-label="رضایت کوکی" aria-describedby="cookie-consent-text">
        <p id="cookie-consent-text">
          این وب‌سایت برای ذخیرهٔ تنظیمات نمایشی و ادامهٔ امن نشست شما از حافظهٔ مرورگر استفاده می‌کند.
          جزئیات در <a routerLink="/privacy">حریم خصوصی</a> آمده است.
        </p>
        <div class="cookie-actions">
          <button type="button" class="primary" (click)="choose('all')">پذیرش همه</button>
          <button type="button" (click)="choose('essential')">فقط ضروری</button>
        </div>
      </section>
    }
  `,
  styles: [`
    .cookie-banner {
      position: fixed; inset-inline: 1rem; bottom: 1rem; z-index: var(--app-z-toast, 60);
      display: flex; flex-wrap: wrap; align-items: center; gap: .75rem 1.25rem;
      max-width: 64rem; margin-inline: auto; padding: 1rem 1.25rem;
      background: var(--app-surface); color: var(--app-text-primary, var(--app-brand-text));
      border: 1px solid var(--app-light-border-color-stronger); border-radius: var(--app-radius-lg, .75rem);
      box-shadow: var(--app-shadow-4, 0 12px 32px rgb(0 0 0 / .25));
    }
    .cookie-banner p { margin: 0; flex: 1 1 18rem; line-height: 1.8; }
    .cookie-actions { display: flex; gap: .5rem; flex-wrap: wrap; }
    .cookie-actions button { min-height: 44px; padding: .5rem 1.1rem; border-radius: var(--app-radius-md, .5rem); border: 1px solid var(--app-light-border-color-stronger); background: var(--app-surface); color: inherit; cursor: pointer; font: inherit; }
    .cookie-actions button.primary { background: var(--app-brand-primary); border-color: var(--app-brand-primary); color: var(--app-on-brand); font-weight: 700; }
    /* Axe link-in-text-block: links inside prose must not rely on color alone. */
    a { color: var(--app-brand-link); text-decoration: underline; text-underline-offset: .25em; }
  `],
})
export class CookieConsentComponent {
  private readonly platformId = inject(PLATFORM_ID);
  readonly visible = signal(true);

  constructor() {
    this.visible.set(this.readChoice() === null);
  }

  @HostListener('window:library:cookie-consent:reopen')
  reopen(): void { this.visible.set(true); }

  choose(choice: CookieConsentChoice): void {
    if (isPlatformBrowser(this.platformId)) {
      try {
        localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify({ choice, savedAt: new Date().toISOString() }));
      } catch { /* storage can be blocked; the banner simply returns next visit */ }
    }
    this.visible.set(false);
  }

  private readChoice(): CookieConsentChoice | null {
    if (!isPlatformBrowser(this.platformId)) return 'essential';
    try {
      const raw = localStorage.getItem(COOKIE_CONSENT_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { choice?: unknown };
      return parsed.choice === 'all' || parsed.choice === 'essential' ? parsed.choice : null;
    } catch {
      return null;
    }
  }
}
