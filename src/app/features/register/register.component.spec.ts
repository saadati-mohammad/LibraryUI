import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { RegisterComponent } from './register.component';
import { AuthService, LoginResponse } from '../../core/service/auth.service';
import { MemberProfile } from '../../core/model/public-catalog.model';

const SESSION: LoginResponse = { token: 'token', username: 'member@example.test', role: 'MEMBER', expiresInSeconds: 3600 };

describe('RegisterComponent', () => {
  let fixture: ComponentFixture<RegisterComponent>;
  let component: RegisterComponent;
  let auth: MockedObject<AuthService>;
  let router: MockedObject<Router>;

  beforeEach(async () => {
    auth = {
      register: vi.fn().mockName('AuthService.register'),
      login: vi.fn().mockName('AuthService.login'),
      requestEmailVerification: vi.fn().mockName('AuthService.requestEmailVerification'),
      verifyEmail: vi.fn().mockName('AuthService.verifyEmail'),
      isAuthenticated: vi.fn(() => false).mockName('AuthService.isAuthenticated'),
      username: vi.fn(() => '').mockName('AuthService.username'),
    } as unknown as MockedObject<AuthService>;
    auth.register.mockReturnValue(of({ id: 1, firstName: 'سارا', lastName: 'احمدی', email: 'member@example.test', phone: null, membershipDate: null, membershipType: null, active: true } satisfies MemberProfile));
    auth.login.mockReturnValue(of(SESSION));
    auth.requestEmailVerification.mockReturnValue(of({ success: true, message: 'پیوند تأیید ارسال شد.' }));
    auth.verifyEmail.mockReturnValue(of({ success: true, message: 'نشانی ایمیل تأیید شد.' }));
    await TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers: [provideNoopAnimations(), provideRouter([]), { provide: AuthService, useValue: auth }],
    }).compileComponents();
    router = TestBed.inject(Router) as MockedObject<Router>;
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(RegisterComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('requests email verification before the member submits registration', () => {
    component.email = 'member@example.test';
    component.requestEmailVerification();

    expect(auth.requestEmailVerification).toHaveBeenCalledWith('member@example.test');
    expect(component.emailVerificationMessage()).toContain('پیوند تأیید');
  });

  it('verifies a copied email token in place and preserves the registration fields', () => {
    component.email = 'member@example.test';
    component.firstName = 'سارا';
    component.lastName = 'احمدی';
    component.requestEmailVerification();
    component.emailVerificationToken = 'a'.repeat(43);

    component.verifyEmail();

    expect(auth.verifyEmail).toHaveBeenCalledWith('a'.repeat(43));
    expect(component.verifiedEmail()).toBe('member@example.test');
    expect(component.firstName).toBe('سارا');
    expect(component.emailVerificationToken).toBe('');
  });

  it('does not request verification for an invalid email address', () => {
    component.email = 'not-an-email';
    component.requestEmailVerification();

    expect(auth.requestEmailVerification).not.toHaveBeenCalled();
    expect(component.emailVerificationMessage()).toContain('ایمیل معتبر');
  });

  it('keeps submit available and reports field errors after an invalid submission', () => {
    const host = fixture.nativeElement as HTMLElement;
    // The shared public header (row 116) has its own search submit button; pick this page's submit.
    const button = [...host.querySelectorAll('button[type="submit"]')]
      .find(candidate => !candidate.closest('app-public-nav')) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    button.click();
    fixture.detectChanges();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('موارد مشخص‌شده');
    expect(host.textContent).toContain('نام را وارد کنید');
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('offers accessible visibility toggles for both password fields', () => {
    const host = fixture.nativeElement as HTMLElement;
    const toggles = host.querySelectorAll('button.reveal');
    expect(toggles.length).toBe(2);
    expect(toggles[0].getAttribute('aria-pressed')).toBe('false');
    (toggles[0] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect((host.querySelector('app-password-field input[name="password"]') as HTMLInputElement).type).toBe('text');
    expect(toggles[0].getAttribute('aria-pressed')).toBe('true');
  });

  it('reports a password mismatch inline and does not call the API', () => {
    component.firstName = 'سارا'; component.lastName = 'احمدی'; component.email = 'sara@example.test';
    component.nationalId = '1234567890'; component.password = 'a-long-password'; component.confirmPassword = 'another-password';
    fixture.detectChanges();
    [...(fixture.nativeElement as HTMLElement).querySelectorAll('button[type="submit"]')]
      .find(candidate => !candidate.closest('app-public-nav'))?.dispatchEvent(new Event('click'));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('تکرار گذرواژه با گذرواژه یکسان نیست');
    expect(auth.register).not.toHaveBeenCalled();
  });
});
