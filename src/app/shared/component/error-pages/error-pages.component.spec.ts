import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ForbiddenComponent, OfflineComponent, ServerErrorComponent } from './error-pages.component';
import { ConnectivityService } from '../../../core/service/connectivity.service';

/**
 * Rows 129/185: the branded error pages must actually render their heading —
 * this is the unit-level proof behind the e2e /403 assertion.
 */
describe('branded error pages (row 129)', () => {
  const render = (type: typeof ForbiddenComponent): string => {
    const fixture = TestBed.createComponent(type);
    fixture.detectChanges();
    const h1 = fixture.nativeElement.querySelector('main h1') as HTMLElement | null;
    expect(h1, 'each error page must render exactly one main h1').not.toBeNull();
    expect(fixture.nativeElement.querySelectorAll('h1').length).toBe(1);
    return h1!.textContent!.trim();
  };

  it('renders the 403 heading', () => {
    TestBed.configureTestingModule({ imports: [ForbiddenComponent], providers: [provideRouter([])] });
    expect(render(ForbiddenComponent)).toBe('دسترسی غیرمجاز');
  });

  it('renders the 500 heading', () => {
    TestBed.configureTestingModule({ imports: [ServerErrorComponent], providers: [provideRouter([])] });
    expect(render(ServerErrorComponent)).toBe('خطای غیرمنتظره');
  });

  it('renders the offline heading and retries through ConnectivityService', () => {
    TestBed.configureTestingModule({
      imports: [OfflineComponent],
      providers: [provideRouter([]), { provide: ConnectivityService, useValue: { retry: vi.fn() } }],
    });
    expect(render(OfflineComponent)).toBe('اتصال برقرار نیست');

    const retry = TestBed.inject(ConnectivityService).retry as ReturnType<typeof vi.fn>;
    (TestBed.createComponent(OfflineComponent).componentInstance as OfflineComponent)['retry']();
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
