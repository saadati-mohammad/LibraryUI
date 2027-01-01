import { TestBed } from '@angular/core/testing';
import { StaffNavigationService } from './staff-navigation.service';

describe('StaffNavigationService', () => {
  let service: StaffNavigationService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(StaffNavigationService);
  });

  it('starts in compact drawer mode with the drawer closed', () => {
    expect(service.isDesktop()).toBe(false);
    expect(service.expanded()).toBe(true);
    expect(service.mobileOpen()).toBe(false);
  });

  it('toggles a modal drawer on compact viewports', () => {
    service.toggle();
    expect(service.mobileOpen()).toBe(true);
    service.toggle();
    expect(service.mobileOpen()).toBe(false);
  });

  it('uses a persistent collapsible rail on desktop', () => {
    service.setViewport(true);
    expect(service.mobileOpen()).toBe(false);
    expect(service.expanded()).toBe(true);

    service.toggle();
    expect(service.expanded()).toBe(false);
    expect(service.mobileOpen()).toBe(false);
  });

  it('closes the mobile drawer when the viewport crosses into desktop mode', () => {
    service.toggle();
    expect(service.mobileOpen()).toBe(true);

    service.setViewport(true);
    expect(service.isDesktop()).toBe(true);
    expect(service.mobileOpen()).toBe(false);
  });

  it('preserves the desktop collapsed preference when returning from compact mode', () => {
    service.setViewport(true);
    service.toggle();
    service.setViewport(false);
    service.setViewport(true);

    expect(service.expanded()).toBe(false);
  });
});
