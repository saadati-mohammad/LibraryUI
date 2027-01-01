import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { ButtonComponent } from '../../ui/button/button.component';

interface IdentityActionResponse {
  success?: boolean;
  message?: string;
}

@Component({
  selector: 'app-identity-action',
  imports: [FormsModule, RouterLink, InlineAlertComponent, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page" dir="rtl" lang="fa">
      <p class="eyebrow">{{ invitation ? 'مدیریت دسترسی' : 'امنیت حساب' }}</p>
      <h1>{{ invitation ? 'ساخت حساب کارکنان' : 'تأیید ایمیل' }}</h1>

      @if (invitation) {
        <p>دعوت شما یک‌بارمصرف است و تا ۴۸ ساعت اعتبار دارد. برای ساخت حساب، اطلاعات زیر را خودتان وارد کنید.</p>
      } @else {
        <p>پیوند تأیید ایمیل را از صندوق ورودی باز کنید یا کد داخل پیام را وارد کنید. اعتبار پیوند ۲۰ دقیقه است.</p>
      }

      @if (error) {
        <app-inline-alert kind="error" title="درخواست هویت انجام نشد"
          [message]="error" [dismissible]="true" (dismissed)="error = ''" />
      }
      @if (message) { <p class="message" role="status">{{ message }}</p> }

      @if (!completed) {
        <form (ngSubmit)="submit()" #identityForm="ngForm">
          <label for="identity-token">کد یک‌بارمصرف</label>
          <input
            id="identity-token"
            name="token"
            type="text"
            [(ngModel)]="token"
            autocomplete="one-time-code"
            inputmode="text"
            dir="ltr"
            minlength="32"
            maxlength="200"
            required
            spellcheck="false"
          />

          @if (invitation) {
            <label for="identity-username">نام کاربری</label>
            <input id="identity-username" name="username" [(ngModel)]="username"
              autocomplete="username" dir="ltr" minlength="3" maxlength="80"
              pattern="[A-Za-z0-9][A-Za-z0-9._@+-]{2,79}" required />

            <label for="identity-display-name">نام نمایشی</label>
            <input id="identity-display-name" name="displayName" [(ngModel)]="displayName"
              autocomplete="name" maxlength="160" required />

            <label for="identity-password">رمز عبور</label>
            <input id="identity-password" name="password" [(ngModel)]="password"
              type="password" autocomplete="new-password" minlength="12" maxlength="128" required />
            <p class="help">رمز عبور باید حداقل ۱۲ نویسه داشته باشد. آن را با کسی به اشتراک نگذارید.</p>
          }

          <app-button type="submit" [disabled]="identityForm.invalid" [loading]="saving">
            {{ saving ? 'در حال ثبت…' : invitation ? 'ساخت حساب و پذیرش دعوت' : 'تأیید ایمیل' }}
          </app-button>
        </form>
      }

      <p><a routerLink="/login">بازگشت به ورود</a></p>
    </main>
  `,
  styles: [`
    :host{display:block}
    .page{max-width:620px;margin:clamp(1rem,6vh,4rem) auto;padding:clamp(1.25rem,4vw,2rem);border:1px solid var(--app-light-border-color);border-radius:16px;background:var(--app-surface);color:var(--app-brand-text);box-shadow:0 12px 36px rgb(0 0 0 / .06)}
    .eyebrow{margin:0 0 .4rem;color:var(--app-text-muted);font-size:.85rem;font-weight:700}
    h1{margin:0 0 1rem;font-size:clamp(1.35rem,4vw,1.8rem)}
    label{display:block;margin-block:1rem .35rem;font-weight:650}
    input{display:block;width:100%;min-height:46px;border:1px solid var(--app-light-border-color-stronger);border-radius:8px;padding:.65rem .75rem;margin-block:.4rem;background:var(--app-page-bg);color:inherit;font:inherit}
    input:focus-visible,button:focus-visible,a:focus-visible{outline:3px solid var(--app-success-text);outline-offset:2px}
    button{min-height:46px;margin-block-start:1rem;padding:.65rem 1rem;background:var(--app-brand-primary);color:var(--app-on-brand);border:0;border-radius:8px;font:inherit;font-weight:700;cursor:pointer}
    button:disabled{opacity:.6;cursor:wait}
    .help{margin:.25rem 0;color:var(--app-text-muted);font-size:.85rem}
    .message{padding:.75rem 1rem;border-radius:9px;line-height:1.8}
    .message{background:var(--app-success-bg);color:var(--app-success-text)}
    a{color:var(--app-brand-link);font-weight:650}
  `],
})
export class IdentityActionComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly destroy = inject(DestroyRef);

  invitation = false;
  token = '';
  username = '';
  displayName = '';
  password = '';
  saving = false;
  completed = false;
  message = '';
  error = '';

  ngOnInit(): void {
    this.invitation = this.route.snapshot.data['invitation'] === true;
    // New mail links use the URL fragment: browsers never send it in the HTTP request
    // to the frontend host, so the capability is absent from CDN/access logs.
    // Continue accepting the old query parameter during the rollout window.
    const fragmentToken = new URLSearchParams(this.route.snapshot.fragment ?? '').get('token');
    this.token = fragmentToken ?? this.route.snapshot.queryParamMap.get('token') ?? '';
    if (this.token) {
      // Remove both legacy query tokens and new fragment tokens from browser history,
      // but retain the one-time capability only in component memory.
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { token: null },
        queryParamsHandling: 'merge',
        fragment: null,
        replaceUrl: true,
      });
      // Email verification has no other fields and can be consumed immediately.
      // Invitation acceptance must wait until the invitee chooses their own credentials.
      if (!this.invitation) this.submit();
    }
  }

  submit(): void {
    if (this.saving || this.completed) return;
    if (this.token.trim().length < 32 || this.token.trim().length > 200) {
      this.error = 'کد یک‌بارمصرف معتبر نیست.';
      return;
    }
    if (this.invitation) {
      if (!/^[A-Za-z0-9][A-Za-z0-9._@+-]{2,79}$/.test(this.username)
          || !this.displayName.trim() || this.displayName.trim().length > 160
          || this.password.length < 12 || this.password.length > 128) {
        this.error = 'نام کاربری، نام نمایشی و رمز عبور را مطابق شرایط وارد کنید.';
        return;
      }
    }

    this.saving = true;
    this.error = '';
    this.message = '';
    const endpoint = this.invitation
      ? 'staff-invitations/accept'
      : 'email-verification/verify';
    const body = this.invitation
      ? { token: this.token.trim(), username: this.username.trim(), displayName: this.displayName.trim(), password: this.password }
      : { token: this.token.trim() };

    this.http.post<IdentityActionResponse>(`${environment.apiUrl}/auth/${endpoint}`, body)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: response => {
          this.saving = false;
          if (response.success !== true) {
            this.error = response.message ?? 'درخواست کامل نشد. دوباره تلاش کنید.';
            return;
          }
          this.completed = true;
          this.token = '';
          this.password = '';
          this.message = this.invitation
            ? 'حساب کارکنان با موفقیت ساخته شد. اکنون با نام کاربری و رمز خود وارد شوید.'
            : 'نشانی ایمیل شما تأیید شد. اکنون می‌توانید به فرم عضویت برگردید و ثبت‌نام را کامل کنید.';
        },
        error: (failure: unknown) => {
          this.saving = false;
          this.error = failure instanceof HttpErrorResponse && failure.status === 410
            ? 'کد یک‌بارمصرف منقضی شده یا قبلاً استفاده شده است.'
            : apiErrorMessage(failure, 'ثبت درخواست انجام نشد. اطلاعات را بررسی و دوباره تلاش کنید.');
        },
      });
  }
}
