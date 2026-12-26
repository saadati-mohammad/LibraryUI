import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/service/auth.service';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="recovery-page" dir="rtl" lang="fa">
      <section class="recovery-card" aria-labelledby="title">
        <a routerLink="/login" class="back-link">بازگشت به ورود</a>
        <p class="eyebrow">امنیت حساب</p><h1 id="title">فراموشی رمز عبور</h1>
        @if (sent()) {
          <p class="success" role="status">اگر حسابی با این ایمیل وجود داشته باشد، لینک بازیابی برای آن ارسال می‌شود. صندوق هرزنامه را هم بررسی کنید.</p>
        } @else {
          <p class="intro">ایمیل حساب خود را وارد کنید تا لینک امن و یک‌بارمصرف تغییر رمز برایتان فرستاده شود.</p>
          <form (ngSubmit)="submit()" #form="ngForm">
            <label for="recoveryEmail">ایمیل حساب</label>
            <input id="recoveryEmail" name="email" type="email" [(ngModel)]="email" required email maxlength="254" autocomplete="email" dir="ltr">
            @if (error()) { <p class="error" role="alert">{{error()}}</p> }
            <button [disabled]="form.invalid || loading()">{{loading() ? 'در حال ارسال…' : 'ارسال لینک بازیابی'}}</button>
          </form>
        }
      </section>
    </main>
  `,
  styles: [`
    :host{display:block}.recovery-page{min-height:70vh;display:grid;place-items:center;padding:24px;background:var(--app-success-bg);color:var(--app-brand-text)}
    .recovery-card{width:min(100%,470px);padding:clamp(22px,5vw,40px);border:1px solid var(--app-brand-300);border-radius:18px;background:var(--app-surface);box-shadow:0 16px 50px rgb(var(--app-brand-primary-rgb) / 0.08)}
    .back-link{color:var(--app-brand-text);font-weight:650;text-decoration:none}.eyebrow{margin:28px 0 5px;color:var(--app-brand-text);font-weight:700}.recovery-card h1{margin:0;font-size:clamp(1.5rem,4vw,2rem)}.intro{line-height:1.9;color:var(--app-text-muted)}
    form{display:grid;gap:10px;margin-top:24px}label{font-weight:700}input{min-height:48px;padding:10px 13px;border:1px solid var(--app-brand-300);border-radius:9px;background:var(--app-surface);color:var(--app-brand-text);font:inherit}input:focus-visible,button:focus-visible{outline:3px solid var(--app-success-text);outline-offset:2px}
    button{min-height:48px;margin-top:8px;border:0;border-radius:9px;background:var(--app-success-text);color:var(--app-on-brand);font:inherit;font-weight:700;cursor:pointer}button:disabled{opacity:.55;cursor:wait}.success,.error{padding:14px;border-radius:10px;line-height:1.8}.success{margin-top:22px;background:var(--app-success-bg);color:var(--app-success-text)}.error{background:var(--app-danger-bg);color:var(--app-danger-text)}
  `],
})
export class ForgotPasswordComponent {
  private readonly auth = inject(AuthService);
  email = '';
  readonly loading = signal(false);
  readonly sent = signal(false);
  readonly error = signal<string | null>(null);

  submit(): void {
    if (this.loading()) return;
    this.loading.set(true); this.error.set(null);
    this.auth.requestPasswordReset(this.email.trim()).subscribe({
      next: () => { this.loading.set(false); this.sent.set(true); },
      error: () => { this.loading.set(false); this.error.set('ارسال درخواست انجام نشد. کمی بعد دوباره تلاش کنید.'); },
    });
  }
}
