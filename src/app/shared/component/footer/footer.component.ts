import { ChangeDetectionStrategy, Component, OnDestroy, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LIBRARY_INFO } from '../../../core/config/library-info';

interface ReleaseInfo {
  version: string | null;
  readyAt: string | null;
}

@Component({
  selector: 'app-footer',
  imports: [RouterLink],
  templateUrl: './footer.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './footer.component.css',
})
export class FooterComponent implements OnDestroy {
  readonly info = LIBRARY_INFO;

  /** Reopen the cookie-consent banner so the stored choice can be changed (row 132). */
  reopenCookieConsent(): void {
    window.dispatchEvent(new Event('library:cookie-consent:reopen'));
  }
  readonly version = signal<string | null>(null);
  readonly readyAt = signal<string | null>(null);
  private readonly controller = new AbortController();

  constructor() {
    void this.loadReleaseInfo();
  }

  ngOnDestroy(): void {
    this.controller.abort();
  }

  private async loadReleaseInfo(): Promise<void> {
    try {
      const response = await fetch('/release-info', { signal: this.controller.signal });
      if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return;
      const info: ReleaseInfo = await response.json();
      if (typeof info.version === 'string' && /^[a-f0-9]{7,8}$/i.test(info.version)) {
        this.version.set(info.version);
      }
      if (typeof info.readyAt === 'string') {
        const date = new Date(info.readyAt);
        if (!Number.isNaN(date.getTime())) {
          this.readyAt.set(new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
            year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Tehran',
          }).format(date));
        }
      }
    } catch { /* Local development, offline mode or unconfigured hosting. */ }
  }
}
