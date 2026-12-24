import { TestBed, discardPeriodicTasks, fakeAsync } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { NotificationCounterService } from './notification-counter.service';
import { AuthService } from './auth.service';

describe('NotificationCounterService', () => {
  let http: HttpTestingController;
  let authenticated: boolean;
  const url = '/api/notifications/unread-count';

  const setup = (): NotificationCounterService => TestBed.inject(NotificationCounterService);

  beforeEach(() => {
    authenticated = true;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { isAuthenticated: () => authenticated } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    // Diagnostic verify: report HOW MANY requests are open and their exact URLs
    // so a leftover is identifiable straight from the check annotation.
    try {
      const open = http.match(() => true);
      if (open.length > 0) {
        throw new Error(
          `leftover ${open.length} request(s): ${open
            .map((r) => `${r.request.method} ${r.request.urlWithParams}`)
            .join(' | ')}`,
        );
      }
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('loads the count synchronously on construction and exposes it', fakeAsync(() => {
    const service = setup();
    const initial = http.match(() => true);
    expect(initial.length, 'requests created at construction').toBe(1);
    initial[0].flush({ count: 5 });
    expect(service.unread()).toBe(5);
    discardPeriodicTasks();
  }));

  it('treats 401/403/network errors as unknown (null), never as zero', fakeAsync(() => {
    const service = setup();
    http.expectOne(url).flush('boom', { status: 401, statusText: 'Unauthorized' });
    expect(service.unread()).toBeNull();

    service.refresh();
    http.expectOne(url).flush('nope', { status: 403, statusText: 'Forbidden' });
    expect(service.unread()).toBeNull();
    expect(service.unread()).not.toBe(0);
    discardPeriodicTasks();
  }));

  it('refresh() after read/read-all fetches again and applies only the newest answer', fakeAsync(() => {
    const service = setup();
    http.expectOne(url).flush({ count: 5 });
    expect(service.unread()).toBe(5);

    service.refresh();
    http.expectOne(url).flush({ count: 0 });
    expect(service.unread()).toBe(0);
    discardPeriodicTasks();
  }));

  it('cancels a stale in-flight response when a newer refresh arrives (race guard)', fakeAsync(() => {
    const service = setup();
    const first = http.expectOne(url); // spliced out of the open list

    // A newer trigger must supersede the in-flight request instead of racing it.
    service.refresh();
    const open = http.match(() => true);
    expect(open.length).toBe(1);
    expect(first.cancelled).toBe(true);

    open[0].flush({ count: 7 });
    expect(service.unread()).toBe(7);
    discardPeriodicTasks();
  }));

  it('never hits the API while logged out and shows unknown', fakeAsync(() => {
    authenticated = false;
    const service = setup();
    http.expectNone(url);
    expect(service.unread()).toBeNull();
    discardPeriodicTasks();
  }));
});
