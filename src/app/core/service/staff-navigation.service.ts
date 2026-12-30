import { Injectable, signal } from '@angular/core';

/**
 * Shared responsive staff-navigation state.
 *
 * Desktop uses a persistent, collapsible rail; compact viewports use a modal drawer.
 * Keeping the state here lets the header and page shell reserve exactly the same space.
 */
@Injectable({ providedIn: 'root' })
export class StaffNavigationService {
  readonly isDesktop = signal(false);
  readonly expanded = signal(true);
  readonly mobileOpen = signal(false);

  setViewport(isDesktop: boolean): void {
    if (this.isDesktop() === isDesktop) return;
    this.isDesktop.set(isDesktop);
    this.mobileOpen.set(false);
  }

  toggle(): void {
    if (this.isDesktop()) {
      this.expanded.update(value => !value);
      return;
    }
    this.mobileOpen.update(value => !value);
  }

  closeMobile(): void {
    this.mobileOpen.set(false);
  }

  get desktopWidth(): number {
    return this.expanded() ? 272 : 76;
  }
}
