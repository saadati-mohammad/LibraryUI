import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AppErrorHandler } from './app-error-handler';

describe('AppErrorHandler', () => {
  let handler: AppErrorHandler;
  let router: { url: string; navigateByUrl: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    router = { url: '/book', navigateByUrl: vi.fn().mockResolvedValue(true) };
    TestBed.configureTestingModule({
      providers: [
        AppErrorHandler,
        { provide: Router, useValue: router },
      ],
    });
    handler = TestBed.inject(AppErrorHandler);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('logs the failure and navigates to the branded 500 screen', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    handler.handleError(new Error('boom'));

    expect(spy).toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/500');
  });

  it('does not loop when the user is already on the 500 screen', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    router.url = '/500';

    handler.handleError(new Error('again'));

    expect(spy).toHaveBeenCalled();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });
});
