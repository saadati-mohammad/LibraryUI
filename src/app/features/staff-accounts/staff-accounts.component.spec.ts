import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '../../core/service/auth.service';
import { StaffAccountService } from '../../core/service/staff-account.service';
import { StaffAccountsComponent } from './staff-accounts.component';

describe('StaffAccountsComponent effective permissions (row 163)', () => {
  const librarian = {
    id: 2, username: 'ketabdar', displayName: 'کتابدار نمونه', email: null,
    role: 'LIBRARIAN' as const, active: true, createdAt: '2026-01-01', updatedAt: '2026-01-01',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [StaffAccountsComponent],
      providers: [
        {
          provide: StaffAccountService,
          useValue: {
            list: () => of([librarian]),
            create: () => of(librarian),
            update: () => of(librarian),
            deactivate: () => of(librarian),
            reactivate: () => of(librarian),
            invite: (email: string, role: string) => of({ id: 9, email, role, token: 'tok-123', expiresAt: '2026-12-31' }),
          },
        },
        { provide: AuthService, useValue: { username: signal('root') } },
      ],
    });
  });

  function render(): { fixture: ReturnType<typeof TestBed.createComponent<StaffAccountsComponent>>; host: HTMLElement } {
    const fixture = TestBed.createComponent(StaffAccountsComponent);
    fixture.detectChanges();
    return { fixture, host: fixture.nativeElement as HTMLElement };
  }

  it('previews the librarian permissions for the selected role and drops the noisy missing-email line', () => {
    const { host } = render();
    const preview = host.querySelector('.effective-permissions');
    expect(preview?.textContent).toContain('catalog.view');
    expect(preview?.textContent).not.toContain('settings.manage');
    expect(host.textContent).not.toContain('ایمیل بازیابی ثبت نشده');
  });

  it('row 86: renders the staff invitation form with email and role fields', () => {
    const { host } = render();
    expect(host.querySelector('#inviteTitle')?.textContent).toContain('دعوت کارمند جدید');
    expect(host.querySelector('input[name="inviteEmail"]')).not.toBeNull();
    expect(host.querySelector('select[name="inviteRole"]')).not.toBeNull();
    expect(host.textContent).toContain('ساخت دعوت');
  });

  it('row 86: creates an invitation and shows the invitation code to hand over', () => {
    const { fixture, host } = render();
    const component = fixture.componentInstance;
    component.inviteDraft.email = 'new@example.com';
    component.inviteDraft.role = 'LIBRARIAN';
    component.invite();
    fixture.detectChanges();

    expect(component.invitation()?.token).toBe('tok-123');
    expect(host.querySelector('.invite-result code')?.textContent).toContain('tok-123');
    expect(host.textContent).toContain('کد دعوت را در اختیار کارمند قرار دهید');
  });

  it('updates the preview live when the role changes to ADMIN', () => {
    const { fixture, host } = render();
    fixture.componentInstance.draftRole.set('ADMIN');
    fixture.detectChanges();
    const preview = host.querySelector('.effective-permissions');
    expect(preview?.textContent).toContain('settings.manage');
    expect(preview?.textContent).toContain('staff.manage');
  });
});
