import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { StaffAccountService } from './staff-account.service';

describe('StaffAccountService', () => {
  let service: StaffAccountService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [StaffAccountService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(StaffAccountService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('requests a mail-delivered invitation without returning or sending a raw token', () => {
    let result: { success: boolean; message?: string } | undefined;
    service.invite('new.staff@example.test', 'LIBRARIAN').subscribe(value => result = value);

    const request = http.expectOne(`${environment.apiUrl}/admin/staff-invitations`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      email: 'new.staff@example.test',
      role: 'LIBRARIAN',
    });
    expect(request.request.body.token).toBeUndefined();
    request.flush({ success: true, message: 'دعوت‌نامه ارسال می‌شود.' });

    expect(result?.success).toBe(true);
  });

  it('keeps SMTP configuration failures visible to the owning staff page', () => {
    let status: number | undefined;
    service.invite('new.staff@example.test', 'LIBRARIAN').subscribe({
      error: failure => status = failure.status,
    });

    const request = http.expectOne(`${environment.apiUrl}/admin/staff-invitations`);
    request.flush(
      { success: false, message: 'Email is not configured' },
      { status: 503, statusText: 'Service Unavailable' },
    );

    expect(status).toBe(503);
  });
});
