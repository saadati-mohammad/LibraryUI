import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { HeaderComponent } from './header.component';
import { provideTestProviders } from '../../../testing/test-providers';

/** یک JWT با exp آینده تا `AuthService.isAuthenticated` در تست true برگرداند. */
function storeValidSession(): void {
  const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }));
  localStorage.setItem('library.auth.token', `e30.${payload}.sig`);
  localStorage.setItem('library.auth.user', 'admin');
}

describe('HeaderComponent', () => {
  let component: HeaderComponent;
  let fixture: ComponentFixture<HeaderComponent>;

  beforeEach(async () => {
    storeValidSession();
    await TestBed.configureTestingModule({
      imports: [HeaderComponent],
      providers: provideTestProviders(),
    })
    .compileComponents();

    fixture = TestBed.createComponent(HeaderComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    localStorage.removeItem('library.auth.token');
    localStorage.removeItem('library.auth.user');
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('navigates to /search with the normalized query in the URL', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate');

    component.searchQuery.set('  كتب  ');
    component.submitSearch();

    expect(navigateSpy).toHaveBeenCalledWith(['/search'], { queryParams: { q: 'کتب' } });
    expect(component.searchQuery()).toBe('کتب');
  });

  it('drops the query param when the box is empty', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate');

    component.searchQuery.set('   ');
    component.submitSearch();

    expect(navigateSpy).toHaveBeenCalledWith(['/search'], {});
  });

  it('binds a labelled search box in the template', () => {
    const host = fixture.nativeElement as HTMLElement;
    const input = host.querySelector<HTMLInputElement>('#header-global-search');
    expect(input).not.toBeNull();
    expect(input!.getAttribute('aria-label')).toContain('جست‌وجوی سراسری');
    expect(host.querySelector('form[role="search"]')).not.toBeNull();
    expect(host.querySelector('form[role="search"] button[type="submit"]')).not.toBeNull();
  });

  it('focuses the header search box on Ctrl+K instead of navigating away', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate');
    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#header-global-search')!;
    input.focus();

    component.onShortcut(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }));

    expect(document.activeElement).toBe(input);
    expect(navigateSpy).not.toHaveBeenCalled();
  });
});
