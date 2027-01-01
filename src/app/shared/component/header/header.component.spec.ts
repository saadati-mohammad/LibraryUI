import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { HeaderComponent } from './header.component';
import { provideTestProviders } from '../../../testing/test-providers';

/** یک JWT با exp آینده تا `AuthService.isAuthenticated` در تست true برگرداند. */
function storeValidSession(): void {
  const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }));
  localStorage.setItem('library.auth.token', `e30.${payload}.sig`);
  localStorage.setItem('library.auth.user', 'admin');
  localStorage.setItem('library.auth.role', 'ADMIN');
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
    localStorage.removeItem('library.auth.role');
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

  it('opens the command palette with Ctrl+K without changing the current route', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate');
    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#header-global-search')!;
    input.focus();

    component.onShortcut(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }));

    expect(component.commandPaletteOpen()).toBe(true);
    expect(navigateSpy).not.toHaveBeenCalled();
  });

  it('filters available commands using normalized Persian text', () => {
    const firstCommand = component.navGroups[0].links[0];
    component.commandPaletteQuery.set(firstCommand.label.slice(0, 3));

    expect(component.commandResults().some(command => command.path === firstCommand.path)).toBe(true);
  });

  it('executes the selected route from the command palette', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigateByUrl');
    component.openCommandPalette();
    component.commandPaletteQuery.set('کتاب');

    const bookCommandIndex = component.commandResults().findIndex(command =>
      command.path === '/book' && command.query === undefined && command.intent === undefined,
    );
    expect(bookCommandIndex).toBeGreaterThanOrEqual(0);
    component.commandPaletteIndex.set(bookCommandIndex);
    component.onCommandPaletteKeydown(new KeyboardEvent('keydown', { key: 'Enter' }));

    expect(navigateSpy).toHaveBeenCalledWith('/book');
    expect(component.commandPaletteOpen()).toBe(false);
  });

  it('offers create quick actions only through effective permissions', () => {
    const intents = component.commandResults().map(command => command.intent).filter(Boolean);
    expect(intents).toEqual(['createBook', 'createMember', 'createLoan']);
  });

  it('routes each create quick action to the owning feature with a one-shot intent', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate');

    for (const [intent, path, create] of [
      ['createBook', '/book', 'book'],
      ['createMember', '/person', 'member'],
      ['createLoan', '/loan', 'loan'],
    ] as const) {
      const command = component.commandResults().find(item => item.intent === intent);
      expect(command).toBeDefined();
      component.executeCommand(command!);
      expect(navigateSpy).toHaveBeenLastCalledWith([path], { queryParams: { create } });
    }
  });

  it('opens and closes the mobile navigation drawer', () => {
    component.navigation.setViewport(false);
    component.toggleNavigation();
    fixture.detectChanges();

    expect(component.navigation.mobileOpen()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('.nav-backdrop')).not.toBeNull();

    component.closeNavigation();
    fixture.detectChanges();
    expect(component.navigation.mobileOpen()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).querySelector('.nav-backdrop')).toBeNull();
  });

  it('collapses the persistent desktop rail without hiding navigation entirely', () => {
    component.navigation.setViewport(true);
    component.toggleNavigation();
    fixture.detectChanges();

    const nav = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('#staff-navigation');
    expect(component.navigation.expanded()).toBe(false);
    expect(component.navigation.mobileOpen()).toBe(false);
    expect(nav?.classList.contains('open')).toBe(true);
    expect(nav?.classList.contains('collapsed')).toBe(true);
  });
});
