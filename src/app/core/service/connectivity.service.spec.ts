import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ConnectivityService } from './connectivity.service';

describe('ConnectivityService', () => {
  let service: ConnectivityService;
  let router: { url: string; navigateByUrl: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    router = { url: '/book', navigateByUrl: vi.fn().mockResolvedValue(true) };
    TestBed.configureTestingModule({
      providers: [
        ConnectivityService,
        { provide: Router, useValue: router },
      ],
    });
    service = TestBed.inject(ConnectivityService);
  });

  it('stores the current page and opens /offline when the connection drops', () => {
    service.goOffline();

    expect(router.navigateByUrl).toHaveBeenNthCalledWith(1, '/offline');
    expect((service as unknown as { returnUrl: string }).returnUrl).toBe('/book');
  });

  it('returns to the remembered page when the connection is back', () => {
    service.goOffline();
    router.url = '/offline';

    service.goOnline();

    expect(router.navigateByUrl).toHaveBeenLastCalledWith('/book');
  });

  it('ignores offline/online transitions that are not on the offline screen', () => {
    router.url = '/dashboard';

    service.goOnline();

    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });
});
