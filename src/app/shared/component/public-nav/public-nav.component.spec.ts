import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';

import { PublicNavComponent } from './public-nav.component';
import { AuthService } from '../../../core/service/auth.service';

describe('PublicNavComponent (row 116)', () => {
  let fixture: ComponentFixture<PublicNavComponent>;
  let component: PublicNavComponent;

  function configure(auth: Partial<Record<keyof AuthService, unknown>>): void {
    TestBed.configureTestingModule({
      imports: [PublicNavComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: AuthService, useValue: auth },
      ],
    });
  }

  it('keeps the search field always visible and navigates to the catalog', () => {
    configure({ isAuthenticated: () => false, username: () => null, role: () => null, logout: vi.fn() });
    fixture = TestBed.createComponent(PublicNavComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const search = el.querySelector('#headerSearch') as HTMLInputElement;
    expect(search).toBeTruthy();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    search.value = ' شازده ';
    (el.querySelector('.header-search button') as HTMLButtonElement).click();
    expect(navigate).toHaveBeenCalledWith(['/catalog'], { queryParams: { q: 'شازده' } });
    expect(el.querySelector('.join-link')).toBeTruthy();
    expect(el.querySelector('.login-link')).toBeTruthy();
    expect(el.querySelector('.avatar-toggle')).toBeNull();
  });

  it('shows the avatar menu with session actions after login', () => {
    const logout = vi.fn();
    configure({ isAuthenticated: () => true, username: () => 'admin', role: () => 'ADMIN', logout });
    fixture = TestBed.createComponent(PublicNavComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.join-link')).toBeNull();
    const toggle = el.querySelector('.avatar-toggle') as HTMLButtonElement;
    expect(toggle).toBeTruthy();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    toggle.click();
    fixture.detectChanges();
    expect(el.querySelector('#user-menu-panel')).toBeTruthy();
    expect(el.textContent).toContain('admin');
    expect(el.textContent).toContain('مدیر سامانه');
    (el.querySelector('.user-panel .logout') as HTMLButtonElement).click();
    expect(logout).toHaveBeenCalled();
    fixture.detectChanges();
    expect(el.querySelector('#user-menu-panel')).toBeNull();
  });

  it('collapses the header while scrolling down', () => {
    configure({ isAuthenticated: () => false, username: () => null, role: () => null, logout: vi.fn() });
    fixture = TestBed.createComponent(PublicNavComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    expect(component.compact()).toBe(false);
    Object.defineProperty(window, 'scrollY', { value: 120, configurable: true, writable: true });
    window.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(component.compact()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('.public-header.compact')).toBeTruthy();
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true, writable: true });
  });
});
