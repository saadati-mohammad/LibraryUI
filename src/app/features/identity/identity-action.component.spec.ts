import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { convertToParamMap } from '@angular/router';
import { IdentityActionComponent } from './identity-action.component';
import { environment } from '../../../environments/environment';

describe('IdentityActionComponent', () => {
  function createFixture(invitation: boolean, token = 'a'.repeat(43), useFragment = true) {
    TestBed.configureTestingModule({
      imports: [IdentityActionComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: {
        snapshot: {
          data: { invitation },
          queryParamMap: convertToParamMap(token && !useFragment ? { token } : {}),
          fragment: token && useFragment ? `token=${encodeURIComponent(token)}` : null,
        },
      },
    });
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(IdentityActionComponent);
    fixture.detectChanges();
    return {
      fixture,
      component: fixture.componentInstance,
      http: TestBed.inject(HttpTestingController),
    };
  }

  it('does not consume an invitation until the invitee chooses credentials', () => {
    const { fixture, component, http } = createFixture(true);

    expect(component.token).toBe('a'.repeat(43));
    expect(component.completed).toBe(false);
    expect((fixture.nativeElement as HTMLElement).querySelector('#identity-username')).not.toBeNull();
    http.expectNone(`${environment.apiUrl}/auth/staff-invitations/accept`);
  });

  it('creates a staff account with invitee-chosen credentials', () => {
    const { fixture, component, http } = createFixture(true);
    component.username = 'new.librarian';
    component.displayName = 'کتابدار جدید';
    component.password = 'a-very-strong-password';

    component.submit();

    const request = http.expectOne(`${environment.apiUrl}/auth/staff-invitations/accept`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      token: 'a'.repeat(43),
      username: 'new.librarian',
      displayName: 'کتابدار جدید',
      password: 'a-very-strong-password',
    });
    request.flush({ success: true, message: 'حساب ساخته شد.' });

    expect(component.completed).toBe(true);
    expect(component.password).toBe('');
    expect(component.message).toContain('حساب کارکنان');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('form')).toBeNull();
  });

  it('does not send an invitation acceptance with invalid credentials', () => {
    const { component, http } = createFixture(true);
    component.username = 'x';
    component.displayName = '';
    component.password = 'weak';

    component.submit();

    expect(component.error).toContain('نام کاربری');
    http.expectNone(`${environment.apiUrl}/auth/staff-invitations/accept`);
  });

  it('automatically consumes a valid email verification link', () => {
    const { component, http } = createFixture(false);
    const request = http.expectOne(`${environment.apiUrl}/auth/email-verification/verify`);
    expect(request.request.body).toEqual({ token: 'a'.repeat(43) });
    request.flush({ success: true, message: 'ایمیل تأیید شد.' });

    expect(component.completed).toBe(true);
    expect(component.message).toContain('تأیید شد');
  });

  it('continues to accept legacy query-string links during migration', () => {
    const { component, http } = createFixture(false, 'b'.repeat(43), false);
    const request = http.expectOne(`${environment.apiUrl}/auth/email-verification/verify`);
    expect(request.request.body).toEqual({ token: 'b'.repeat(43) });
    request.flush({ success: true, message: 'verified' });
    expect(component.completed).toBe(true);
  });

  it('keeps a failed one-time invitation visible as an actionable error', () => {
    const { component, http } = createFixture(true);
    component.username = 'new.librarian';
    component.displayName = 'کتابدار جدید';
    component.password = 'a-very-strong-password';
    component.submit();

    const request = http.expectOne(`${environment.apiUrl}/auth/staff-invitations/accept`);
    request.flush({ message: 'Expired' }, { status: 410, statusText: 'Gone' });

    expect(component.completed).toBe(false);
    expect(component.error).toContain('منقضی');
    expect(component.token).toBe('a'.repeat(43));
  });
});
