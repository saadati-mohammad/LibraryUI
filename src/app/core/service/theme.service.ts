import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, inject } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';

export type Theme = 'light' | 'dark';
export type ThemeChoice = Theme | 'system';
const STORAGE_KEY = 'library-theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroy = inject(DestroyRef);
  private readonly choiceSubject = new BehaviorSubject<ThemeChoice>(this.readChoice());
  private readonly themeSubject = new BehaviorSubject<Theme>(this.resolve(this.choiceSubject.value));
  readonly currentTheme$: Observable<Theme> = this.themeSubject.asObservable();
  readonly choice$: Observable<ThemeChoice> = this.choiceSubject.asObservable();

  constructor() {
    this.applyTheme(this.themeSubject.value);
    if (isPlatformBrowser(this.platformId) && typeof window.matchMedia === 'function') {
      const media = window.matchMedia('(prefers-color-scheme: dark)');
      const onChange = (): void => { if (this.choiceSubject.value === 'system') this.refresh(); };
      media.addEventListener('change', onChange);
      this.destroy.onDestroy(() => media.removeEventListener('change', onChange));
    }
  }
  get currentTheme(): Theme { return this.themeSubject.value; }
  get choice(): ThemeChoice { return this.choiceSubject.value; }
  toggleTheme(): void { this.setTheme(this.currentTheme === 'dark' ? 'light' : 'dark'); }
  setTheme(theme: ThemeChoice): void {
    this.choiceSubject.next(theme); this.refresh();
    if (isPlatformBrowser(this.platformId)) {
      try { localStorage.setItem(STORAGE_KEY, theme); } catch { /* Continue in memory when storage is unavailable. */ }
    }
  }
  private readChoice(): ThemeChoice {
    if (isPlatformBrowser(this.platformId)) {
      try { const value = localStorage.getItem(STORAGE_KEY); if (value === 'light' || value === 'dark' || value === 'system') return value; } catch { /* use system */ }
    }
    return 'system';
  }
  private resolve(choice: ThemeChoice): Theme {
    if (choice !== 'system') return choice;
    return isPlatformBrowser(this.platformId) && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  private refresh(): void { const theme = this.resolve(this.choiceSubject.value); this.themeSubject.next(theme); this.applyTheme(theme); }
  private applyTheme(theme: Theme): void { this.document.documentElement?.setAttribute('data-theme', theme); }
}
