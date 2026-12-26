import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, PLATFORM_ID, inject, signal } from '@angular/core';

type TextSize = 'normal' | 'large' | 'larger';
@Component({
  selector: 'app-accessibility-controls',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<details class="accessibility" dir="rtl"><summary>تنظیمات نمایش و دسترس‌پذیری</summary>
    <fieldset><legend>اندازهٔ متن</legend>
      <button type="button" [attr.aria-pressed]="size() === 'normal'" (click)="setSize('normal')">معمولی</button>
      <button type="button" [attr.aria-pressed]="size() === 'large'" (click)="setSize('large')">بزرگ</button>
      <button type="button" [attr.aria-pressed]="size() === 'larger'" (click)="setSize('larger')">بزرگ‌تر</button>
    </fieldset>
    <label><input type="checkbox" [checked]="contrast()" (change)="setContrast($any($event.target).checked)"> کنتراست بیشتر برای اجزای سازگار</label>
    <label><input type="checkbox" [checked]="dyslexia()" (change)="setDyslexia($any($event.target).checked)"> حالت خواناتر (فاصله و ارتفاع خط بیشتر، مناسب نارساخوانی)</label>
    <p>این تنظیمات در همین مرورگر ذخیره می‌شوند؛ بزرگ‌نمایی مرورگر نیز قابل استفاده است.</p>
  </details>`,
  styles: [`.accessibility{max-width:72rem;margin:1rem auto;padding:.75rem 1rem;background:var(--app-light-bg-secondary);color:var(--app-light-text-primary);border:1px solid var(--app-light-border-color-stronger);border-radius:.6rem}summary{cursor:pointer;font-weight:700;min-height:2.75rem;display:flex;align-items:center}summary::before{content:'◂';margin-inline-end:.5rem}details[open] summary::before{content:'▾'}fieldset{border:0;padding:0;margin:.5rem 0}legend{font-weight:600}button{margin:.25rem;min-height:44px;padding:.4rem .8rem;border:1px solid var(--app-light-border-color-stronger);border-radius:.4rem;background:var(--app-light-bg-tertiary);color:inherit}button[aria-pressed=true]{outline:2px solid var(--app-light-text-link);font-weight:700}input{width:1.2rem;height:1.2rem;vertical-align:middle}p{font-size:.9rem} @media print{:host{display:none}}`],
})
export class AccessibilityControlsComponent {
  private readonly document = inject(DOCUMENT);
  private readonly platform = inject(PLATFORM_ID);
  readonly size = signal<TextSize>('normal');
  readonly contrast = signal(false);
  readonly dyslexia = signal(false);
  constructor() {
    if (!isPlatformBrowser(this.platform)) return;
    try {
      const size = localStorage.getItem('library.text-size');
      if (size === 'large' || size === 'larger') this.size.set(size);
      this.contrast.set(localStorage.getItem('library.high-contrast') === 'true');
      this.dyslexia.set(localStorage.getItem('library.dyslexia') === 'true');
    } catch { /* settings remain usable for this session */ }
    this.apply();
  }
  setSize(value: TextSize): void { this.size.set(value); this.apply(); this.save('library.text-size', value); }
  setContrast(value: boolean): void { this.contrast.set(value); this.apply(); this.save('library.high-contrast', String(value)); }
  setDyslexia(value: boolean): void { this.dyslexia.set(value); this.apply(); this.save('library.dyslexia', String(value)); }
  private apply(): void {
    this.document.documentElement.setAttribute('data-text-size', this.size());
    this.document.documentElement.toggleAttribute('data-high-contrast', this.contrast());
    this.document.documentElement.toggleAttribute('data-dyslexia', this.dyslexia());
  }
  private save(key: string, value: string): void {
    if (!isPlatformBrowser(this.platform)) return;
    try { localStorage.setItem(key, value); } catch { /* storage can be blocked */ }
  }
}
