import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { BaseLayoutComponent } from './base-layout.component';
import { provideTestProviders } from '../../testing/test-providers';

@Component({
  template: '<div class="container"><h1>عنوان صفحهٔ آزمایشی</h1></div>',
})
class StubPage {}

describe('BaseLayoutComponent', () => {
  let component: BaseLayoutComponent;
  let fixture: ComponentFixture<BaseLayoutComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BaseLayoutComponent],
      providers: [
        ...provideTestProviders(),
        provideRouter([
          { path: 'nav-a', component: StubPage, title: 'صفحه نخست' },
          { path: 'nav-b', component: StubPage, title: 'صفحه دوم' },
        ]),
      ],
    })
    .compileComponents();

    fixture = TestBed.createComponent(BaseLayoutComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows the progress bar while a navigation runs and removes it afterwards', async () => {
    const router = TestBed.inject(Router);
    const barsDuringNav: (Element | null)[] = [];
    const sawNavigating: boolean[] = [];
    router.events.subscribe(() => {
      sawNavigating.push(component.navigating());
      if (sawNavigating[sawNavigating.length - 1]) {
        fixture.detectChanges();
        barsDuringNav.push((fixture.nativeElement as HTMLElement).querySelector('.route-progress'));
      }
    });

    await router.navigate(['/nav-a']);
    await router.navigate(['/nav-b']);
    fixture.detectChanges();

    expect(barsDuringNav.length).toBeGreaterThan(0);
    expect(barsDuringNav.every((bar) => bar !== null)).toBe(true);
    expect(component.navigating()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).querySelector('.route-progress')).toBeNull();
  });

  it('announces the page title and moves focus to its heading after a user navigation', async () => {
    const router = TestBed.inject(Router);

    // ناوبری اول = بارگذاری صفحه؛ نباید اعلامی بدهد یا فوکوس را بدزدد.
    await router.navigate(['/nav-a']);
    fixture.detectChanges();
    expect(component.routeAnnouncement()).toBe('');

    await router.navigate(['/nav-b']);
    fixture.detectChanges();

    expect(component.routeAnnouncement()).toBe('صفحه دوم باز شد.');
    const liveRegion = (fixture.nativeElement as HTMLElement).querySelector('[aria-live="polite"]');
    expect(liveRegion?.textContent).toContain('صفحه دوم باز شد.');

    const heading = (fixture.nativeElement as HTMLElement).querySelector('#main-content h1');
    expect(heading).not.toBeNull();
    expect(document.activeElement).toBe(heading);
  });

  it('keeps the live region in the DOM from the start so announcements are heard', () => {
    const liveRegion = (fixture.nativeElement as HTMLElement).querySelector('[aria-live="polite"]');
    expect(liveRegion).not.toBeNull();
    expect(liveRegion!.textContent!.trim()).toBe('');
  });

  it('does not reserve sidebar space for routes that do not use the staff shell', () => {
    component.staffNavigation.setViewport(true);
    fixture.detectChanges();

    const shell = (fixture.nativeElement as HTMLElement).querySelector('.staff-main-shell');
    expect(shell?.classList.contains('staff-main-shell-expanded')).toBe(false);
    expect(shell?.classList.contains('staff-main-shell-collapsed')).toBe(false);
  });
});
