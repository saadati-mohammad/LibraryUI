import { TestBed } from '@angular/core/testing';
import { DOCUMENT } from '@angular/common';

import { ThemeService } from './theme.service';

describe('ThemeService', () => {
    let service: ThemeService;
    let document: Document;

    beforeEach(() => {
        localStorage.removeItem('library-theme');
        TestBed.configureTestingModule({});
        service = TestBed.inject(ThemeService);
        document = TestBed.inject(DOCUMENT);
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    it('toggleTheme switches between light and dark instead of throwing', () => {
        const initial = service.currentTheme;
        expect(() => service.toggleTheme()).not.toThrow();
        expect(service.currentTheme).not.toBe(initial);
    });

    it('reflects the active theme on the document element', () => {
        service.setTheme('dark');
        expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
        service.setTheme('light');
        expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    });

    it('persists the chosen theme', () => {
        service.setTheme('dark');
        expect(localStorage.getItem('library-theme')).toBe('dark');
    });

    it('emits the new theme to subscribers', async () => {
        service.setTheme('dark');
        service.currentTheme$.subscribe((theme) => {
            expect(theme).toBe('dark');
            ;
        });
    });

    it('row 100: resolves the system choice from the OS preference and follows changes', () => {
        const listeners: (() => void)[] = [];
        const media = {
            matches: true,
            addEventListener: (_type: string, cb: () => void) => { listeners.push(cb); },
            removeEventListener: () => undefined,
        };
        const original = window.matchMedia;
        (window as unknown as { matchMedia: () => unknown }).matchMedia = () => media;
        try {
            TestBed.resetTestingModule();
            TestBed.configureTestingModule({});
            const fresh = TestBed.inject(ThemeService);
            const doc = TestBed.inject(DOCUMENT);
            fresh.setTheme('system');
            expect(fresh.choice).toBe('system');
            expect(fresh.currentTheme).toBe('dark');
            expect(doc.documentElement.getAttribute('data-theme')).toBe('dark');
            // The saved choice stays "system" (three-state, not a frozen dark/light).
            expect(localStorage.getItem('library-theme')).toBe('system');
            media.matches = false;
            listeners.forEach((notify) => notify());
            expect(fresh.currentTheme).toBe('light');
            expect(doc.documentElement.getAttribute('data-theme')).toBe('light');
        } finally {
            (window as unknown as { matchMedia: unknown }).matchMedia = original;
            localStorage.removeItem('library-theme');
        }
    });
});
