import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { NgForm, NgModel } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/service/auth.service';
import { PublicNavComponent } from '../../shared/component/public-nav/public-nav.component';
import { PasswordFieldComponent } from '../../ui/password-field/password-field.component';
import { PhoneInputComponent } from '../../ui/phone-input/phone-input.component';

@Component({
  selector: 'app-register',
  imports: [FormsModule, RouterLink, PublicNavComponent, PasswordFieldComponent, PhoneInputComponent],
  template: `
    <app-public-nav />
    <main class="register-page">
      <section class="register-card" aria-labelledby="register-title">
        <p class="eyebrow">عضویت در کتابخانه</p>
        <h1 id="register-title">ساخت حساب کاربری</h1>
        <p class="intro">با حساب خود می‌توانید رزروها و وضعیت امانت را پیگیری کنید.</p>
        <form (ngSubmit)="submit(registerForm)" #registerForm="ngForm" novalidate>
          @if (submitted() && (registerForm.invalid || passwordMismatch)) {
            <p class="error-summary" role="alert">لطفاً موارد مشخص‌شده را بررسی کنید.</p>
          }
          <div class="name-grid">
            <label>نام<input name="firstName" [(ngModel)]="firstName" #firstNameField="ngModel" autocomplete="given-name" required maxlength="100" [attr.aria-invalid]="showError(firstNameField)" aria-describedby="firstNameError">
              @if (showError(firstNameField)) { <small class="field-error" id="firstNameError">نام را وارد کنید.</small> }
            </label>
            <label>نام خانوادگی<input name="lastName" [(ngModel)]="lastName" #lastNameField="ngModel" autocomplete="family-name" required maxlength="100" [attr.aria-invalid]="showError(lastNameField)" aria-describedby="lastNameError">
              @if (showError(lastNameField)) { <small class="field-error" id="lastNameError">نام خانوادگی را وارد کنید.</small> }
            </label>
          </div>
          <label>ایمیل<input name="email" [(ngModel)]="email" (ngModelChange)="onEmailChanged()" #emailField="ngModel" type="email" autocomplete="email" required maxlength="254" autocapitalize="none" [attr.aria-invalid]="showError(emailField)" aria-describedby="emailError">
            @if (showError(emailField)) { <small class="field-error" id="emailError">{{ emailField.errors?.['required'] ? 'ایمیل را وارد کنید.' : 'یک نشانی ایمیل معتبر وارد کنید.' }}</small> }
          </label>
          <div class="email-verification-actions">
            <button type="button" class="secondary-button" [disabled]="loading()" (click)="requestEmailVerification()">
              {{ loading() ? 'در حال ارسال…' : 'ارسال پیوند تأیید ایمیل' }}
            </button>
            @if (emailVerificationMessage()) {
              <p class="verification-message" role="status">{{ emailVerificationMessage() }}</p>
            }
            @if (emailVerificationRequested() && verifiedEmail() !== email.trim().toLowerCase()) {
              <label>کد داخل ایمیل را وارد کنید
                <input name="emailVerificationToken" [(ngModel)]="emailVerificationToken" type="text"
                  autocomplete="one-time-code" inputmode="text" maxlength="200" dir="ltr"
                  placeholder="کد یک‌بارمصرف" />
              </label>
              <button type="button" class="secondary-button" [disabled]="loading() || emailVerificationToken.trim().length < 32"
                (click)="verifyEmail()">تأیید کد ایمیل</button>
            }
            @if (verifiedEmail() === email.trim().toLowerCase() && email.trim()) {
              <p class="verification-message" role="status">نشانی ایمیل تأیید شده است.</p>
            }
          </div>
          <label>کد ملی<input name="nationalId" [(ngModel)]="nationalId" #nationalIdField="ngModel" type="text" inputmode="numeric" autocomplete="off" required minlength="10" maxlength="10" pattern="[0-9]{10}" dir="ltr" [attr.aria-invalid]="showError(nationalIdField)" aria-describedby="nationalIdHelp nationalIdError">
            <small id="nationalIdHelp">برای اتصال حساب به پروندهٔ عضویت کتابخانه</small>
            @if (showError(nationalIdField)) { <small class="field-error" id="nationalIdError">کد ملی باید دقیقاً ۱۰ رقم انگلیسی باشد.</small> }
          </label>
          <app-phone-input name="phone" [(ngModel)]="phone" label="شمارهٔ همراه (اختیاری)" [maxLength]="30" />
          <app-password-field id="register-password" name="password" [(ngModel)]="password" #passwordField="ngModel"
            label="گذرواژه" [required]="true" [minLength]="12" [maxLength]="128"
            [showError]="showError(passwordField)" errorText="گذرواژه باید دست‌کم ۱۲ نویسه داشته باشد." />
          <app-password-field id="register-confirm-password" name="confirmPassword" [(ngModel)]="confirmPassword" #confirmField="ngModel"
            label="تکرار گذرواژه" [required]="true" [minLength]="12" [maxLength]="128" [showStrength]="false"
            [showError]="showError(confirmField) || passwordMismatch"
            [errorText]="passwordMismatch ? 'تکرار گذرواژه با گذرواژه یکسان نیست.' : 'تکرار گذرواژه را وارد کنید.'" />
          @if (password.length > 0 && password === confirmPassword) { <small class="requirement met">✓ گذرواژه‌ها یکسان باشند</small> }
          @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
          <button type="submit" [disabled]="loading()" [attr.aria-busy]="loading()">{{ loading() ? 'در حال ایجاد حساب…' : 'ایجاد حساب' }}</button>
        </form>
        <p class="sign-in">حساب دارید؟ <a routerLink="/login">وارد شوید</a></p>
      </section>
    </main>
  `,
  styles: [`
    .field-group{display:grid;gap:6px}.register-card small{color:var(--app-text-muted)}
    :host{display:block;min-height:100vh;background:var(--app-page-bg);color:var(--app-brand-text)}.register-page{padding:38px 16px 70px}.register-card{width:min(560px,100%);margin:auto;padding:clamp(22px,5vw,42px);background:var(--app-surface);border:1px solid var(--app-light-border-color);border-radius:22px;box-shadow:0 12px 38px rgb(var(--app-brand-primary-rgb) / 0.04)}.eyebrow{margin:0;color:var(--app-brand-link);font-weight:700}.register-card h1{font-size:clamp(1.8rem,5vw,2.5rem);margin:5px 0}.intro{color:var(--app-text-muted);line-height:1.8;margin:5px 0 24px}.register-card form{display:grid;gap:14px}.register-card label{display:grid;gap:6px;font-weight:650}.register-card input{height:48px;width:100%;border:1px solid var(--app-light-border-color);border-radius:10px;padding:0 12px;font:inherit;color:var(--app-brand-text);background:var(--app-surface)}.register-card input:focus-visible,.register-card button:focus-visible{outline:3px solid var(--app-brand-300);outline-offset:2px}.register-card input[aria-invalid=true]{border-color:var(--app-danger-border)}.register-card small{color:var(--app-text-muted);font-weight:400}.register-card .field-error,.error-summary,.error{color:var(--app-danger-text)}.name-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.optional{font-weight:400;color:var(--app-text-muted);font-size:.85rem}.password-control{display:flex;align-items:center;gap:8px}.password-control input{flex:1;min-width:0}.reveal{height:40px;padding:0 10px;border:1px solid var(--app-light-border-color);border-radius:8px;background:var(--app-page-bg);color:var(--app-brand-primary);font:inherit;cursor:pointer}.requirement{font-size:.85rem}.requirement.met{color:var(--app-success-text)}.register-card form>button{min-height:49px;border:0;border-radius:11px;background:var(--app-brand-primary);color:var(--app-on-brand);font:inherit;font-weight:700;cursor:pointer}.register-card form>button:disabled{opacity:.7;cursor:wait}.email-verification-actions{display:grid;gap:8px}.secondary-button{min-height:44px;padding:.5rem .85rem;border:1px solid var(--app-light-border-color-stronger);border-radius:10px;background:var(--app-page-bg);color:var(--app-brand-primary);font:inherit;font-weight:650;cursor:pointer}.secondary-button:disabled{opacity:.65;cursor:wait}.verification-message{margin:0;padding:10px;border-radius:9px;background:var(--app-success-bg);color:var(--app-success-text);line-height:1.7}.error-summary,.error{margin:0;padding:11px;border-radius:9px;background:var(--app-danger-bg)}.sign-in{text-align:center;margin:20px 0 0;color:var(--app-text-muted)}.sign-in a{color:var(--app-brand-link);font-weight:700}@media(max-width:480px){.register-page{padding-top:22px}.name-grid{grid-template-columns:1fr}}
    .register-card small{color:var(--app-text-muted)!important}
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);

  firstName = ''; lastName = ''; email = ''; nationalId = ''; phone = ''; password = ''; confirmPassword = '';
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly submitted = signal(false);
  readonly emailVerificationMessage = signal<string | null>(null);
  readonly emailVerificationRequested = signal(false);
  readonly verifiedEmail = signal<string | null>(null);
  emailVerificationToken = '';

  get passwordMismatch(): boolean { return this.confirmPassword.length > 0 && this.password !== this.confirmPassword; }

  showError(control: NgModel | null | undefined): boolean {
    return !!control?.invalid && (control.touched || this.submitted());
  }

  onEmailChanged(): void {
    const currentEmail = this.email.trim().toLowerCase();
    if (this.verifiedEmail() && this.verifiedEmail() !== currentEmail) {
      this.verifiedEmail.set(null);
    }
    if (this.emailVerificationRequested() && this.emailVerificationRequestedFor !== currentEmail) {
      this.emailVerificationRequested.set(false);
      this.emailVerificationMessage.set(null);
      this.emailVerificationToken = '';
    }
  }

  private emailVerificationRequestedFor: string | null = null;

  verifyEmail(): void {
    if (this.loading()) return;
    const token = this.emailVerificationToken.trim();
    if (token.length < 32 || token.length > 200) {
      this.emailVerificationMessage.set('کد تأیید واردشده معتبر نیست.');
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.auth.verifyEmail(token).subscribe({
      next: response => {
        this.loading.set(false);
        if (!response.success) {
          this.emailVerificationMessage.set('کد تأیید معتبر نیست یا منقضی شده است.');
          return;
        }
        this.verifiedEmail.set(this.email.trim().toLowerCase());
        this.emailVerificationToken = '';
        this.emailVerificationMessage.set('نشانی ایمیل شما با موفقیت تأیید شد.');
      },
      error: (failure: unknown) => {
        this.loading.set(false);
        this.emailVerificationMessage.set(failure instanceof HttpErrorResponse && failure.status === 410
          ? 'کد تأیید منقضی یا قبلاً استفاده شده است. پیوند تازه درخواست کنید.'
          : 'تأیید ایمیل انجام نشد. کد را بررسی و دوباره تلاش کنید.');
      },
    });
  }

  requestEmailVerification(): void {
    if (this.loading()) return;
    const email = this.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      this.emailVerificationMessage.set('ابتدا یک نشانی ایمیل معتبر وارد کنید.');
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.emailVerificationMessage.set(null);
    this.verifiedEmail.set(null);
    this.emailVerificationToken = '';
    this.auth.requestEmailVerification(email).subscribe({
      next: response => {
        this.loading.set(false);
        this.emailVerificationRequested.set(true);
        this.emailVerificationRequestedFor = email;
        this.emailVerificationMessage.set('در صورت معتبر بودن نشانی، پیوند و کد تأیید به ایمیل شما ارسال می‌شود. می‌توانید کد را همین‌جا وارد کنید یا پیوند داخل ایمیل را باز کنید.');
      },
      error: (failure: unknown) => {
        this.loading.set(false);
        if (failure instanceof HttpErrorResponse && failure.status === 503) {
          this.emailVerificationMessage.set('ارسال ایمیل در حال حاضر برای این سامانه پیکربندی نشده است.');
        } else if (failure instanceof HttpErrorResponse && failure.status === 429) {
          this.emailVerificationMessage.set('برای این ایمیل به‌تازگی پیوند ارسال شده است؛ کمی بعد دوباره تلاش کنید.');
        } else {
          this.emailVerificationMessage.set('ارسال پیوند ممکن نشد. اتصال را بررسی و دوباره تلاش کنید.');
        }
      },
    });
  }

  submit(form: NgForm): void {
    if (this.loading()) return;
    this.submitted.set(true);
    form.control.markAllAsTouched();
    if (form.invalid || this.passwordMismatch) {
      this.error.set(null);
      queueMicrotask(() => {
        const firstInvalid = this.host.nativeElement.querySelector('[aria-invalid="true"]') as HTMLElement | null;
        firstInvalid?.focus();
      });
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    const credentials = { firstName: this.firstName.trim(), lastName: this.lastName.trim(), email: this.email.trim().toLowerCase(), nationalId: this.nationalId.trim(), phone: this.phone.trim() || null, password: this.password };
    this.auth.register(credentials).subscribe({
      next: () => this.auth.login(credentials.email, credentials.password).subscribe({
        next: () => { this.loading.set(false); void this.router.navigateByUrl('/account'); },
        error: () => { this.loading.set(false); this.error.set('حساب ساخته شد، اما ورود خودکار انجام نشد. از صفحهٔ ورود وارد شوید.'); },
      }),
      error: (failure: unknown) => {
        this.loading.set(false);
        if (failure instanceof HttpErrorResponse && failure.status === 409) this.error.set('حسابی با این ایمیل یا کد ملی وجود دارد.');
        else if (failure instanceof HttpErrorResponse && failure.status === 403) this.error.set('پیش از ثبت‌نام، پیوندی را که به ایمیل شما ارسال شده باز کنید و دوباره تلاش کنید.');
        else if (failure instanceof HttpErrorResponse && failure.status === 503) this.error.set('ثبت‌نام در حال حاضر توسط مدیر سامانه غیرفعال است.');
        else if (failure instanceof HttpErrorResponse && failure.status === 0) this.error.set('ارتباط با سرور برقرار نشد. اتصال شبکه را بررسی کنید.');
        else this.error.set('ایجاد حساب ممکن نشد. اطلاعات را بررسی و دوباره تلاش کنید.');
      },
    });
  }
}
