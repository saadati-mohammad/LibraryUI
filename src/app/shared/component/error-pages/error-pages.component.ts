import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ConnectivityService } from '../../../core/service/connectivity.service';

/** 403 — authenticated but the current role may not open the requested screen. */
@Component({
  selector: 'app-forbidden',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <main class="page branded" dir="rtl">
      <p class="code" aria-hidden="true">۴۰۳</p>
      <h1>دسترسی غیرمجاز</h1>
      <p>نقش فعلی شما اجازهٔ دیدن این صفحه را ندارد. اگر فکر می‌کنید این اشتباه است، با مدیر سیستم تماس بگیرید.</p>
      <p><a routerLink="/">بازگشت به صفحهٔ اصلی</a></p>
    </main>
  `,
  styles: `
    .page{min-height:60vh;display:grid;place-content:center;gap:.75rem;text-align:center;padding:2rem 1rem}
    .code{font-size:3rem;font-weight:800;color:var(--app-light-border-color,var(--app-text-muted));margin:0}
    h1{margin:0;font-size:1.5rem}
    p{margin:0;line-height:1.9}
    a{color:var(--app-brand-primary);font-weight:600}
  `,
})
export class ForbiddenComponent {}

/** 500 — an unexpected client/server failure surfaced by the global error handler. */
@Component({
  selector: 'app-server-error',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <main class="page branded" dir="rtl">
      <p class="code" aria-hidden="true">۵۰۰</p>
      <h1>خطای غیرمنتظره</h1>
      <p>متأسفانه پردازش این درخواست ناتمام ماند. چند لحظهٔ دیگر دوباره تلاش کنید؛ اگر ادامه یافت، موضوع را به مدیر سیستم اطلاع دهید.</p>
      <p class="actions">
        <button type="button" (click)="retry()">تلاش دوباره</button>
        <a routerLink="/">بازگشت به صفحهٔ اصلی</a>
      </p>
    </main>
  `,
  styles: `
    .page{min-height:60vh;display:grid;place-content:center;gap:.75rem;text-align:center;padding:2rem 1rem}
    .code{font-size:3rem;font-weight:800;color:var(--app-light-border-color,var(--app-text-muted));margin:0}
    h1{margin:0;font-size:1.5rem}
    p{margin:0;line-height:1.9}
    .actions{display:flex;gap:.75rem;justify-content:center;align-items:center}
    a{color:var(--app-brand-primary);font-weight:600}
    button{min-height:44px;padding:.5rem 1.25rem;border:0;border-radius:8px;background:var(--app-brand-primary);color:var(--app-on-brand);cursor:pointer;font:inherit}
  `,
})
export class ServerErrorComponent {
  retry(): void {
    window.location.reload();
  }
}

/** Offline — shown when the browser reports the connection is gone. */
@Component({
  selector: 'app-offline',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <main class="page branded" dir="rtl">
      <p class="code" aria-hidden="true">آفلاین</p>
      <h1>اتصال برقرار نیست</h1>
      <p>به نظر می‌رسد دستگاه شما به اینترنت متصل نیست. پس از بازگشت اتصال، این صفحه به‌صورت خودکار به مسیر قبلی برمی‌گردد یا می‌توانید دستی تلاش کنید.</p>
      <p class="actions">
        <button type="button" (click)="retry()">تلاش دوباره</button>
        <a routerLink="/">بازگشت به صفحهٔ اصلی</a>
      </p>
    </main>
  `,
  styles: `
    .page{min-height:60vh;display:grid;place-content:center;gap:.75rem;text-align:center;padding:2rem 1rem}
    .code{font-size:2rem;font-weight:800;color:var(--app-light-border-color,var(--app-text-muted));margin:0}
    h1{margin:0;font-size:1.5rem}
    p{margin:0;line-height:1.9}
    .actions{display:flex;gap:.75rem;justify-content:center;align-items:center}
    a{color:var(--app-brand-primary);font-weight:600}
    button{min-height:44px;padding:.5rem 1.25rem;border:0;border-radius:8px;background:var(--app-brand-primary);color:var(--app-on-brand);cursor:pointer;font:inherit}
  `,
})
export class OfflineComponent {
  private readonly connectivity = inject(ConnectivityService);

  retry(): void {
    this.connectivity.retry();
  }
}
