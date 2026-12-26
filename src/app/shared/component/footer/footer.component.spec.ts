import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { provideRouter } from '@angular/router';
import { FooterComponent } from './footer.component';

describe('FooterComponent', () => {
  let fixture: ComponentFixture<FooterComponent>;

  beforeEach(async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ version: 'abcdef01', readyAt: '2025-01-01T00:00:00.000Z' }),
    }));
    await TestBed.configureTestingModule({ imports: [FooterComponent], providers: [provideRouter([])] }).compileComponents();
    fixture = TestBed.createComponent(FooterComponent);
    fixture.detectChanges();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('shows the deployed revision and ready date in Persian', async () => {
    await vi.waitFor(() => expect(fixture.componentInstance.version()).toBe('abcdef01'));
    fixture.detectChanges();
    expect(fixture.componentInstance.readyAt()).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('abcdef01');
    expect(fixture.nativeElement.textContent).not.toContain('نامشخص');
  });

  it('renders library info, hours and static-page links (rows 28, 81)', () => {
    const host = fixture.nativeElement as HTMLElement;
    const hrefs = [...host.querySelectorAll('a')].map(a => a.getAttribute('href'));
    expect(hrefs).toContain('/about');
    expect(hrefs).toContain('/hours');
    expect(hrefs).toContain('/privacy');
    expect(hrefs).toContain('/accessibility');
    expect(host.textContent).toContain('شنبه تا چهارشنبه');
    expect(host.querySelector('button.footer-link-button')).not.toBeNull();
  });
});
