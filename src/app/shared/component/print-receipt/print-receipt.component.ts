import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Input, PLATFORM_ID, inject } from '@angular/core';

export interface ReceiptField { label: string; value: string; }
@Component({
  selector: 'app-print-receipt', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section class="receipt-preview"><h2>{{title}}</h2><p>پیش‌نمایش از داده‌های موجود صفحه است؛ پیش از چاپ صحت اطلاعات را بررسی کنید.</p><dl>@for(field of fields;track $index){<div><dt>{{field.label}}</dt><dd><bdi>{{field.value}}</bdi></dd></div>}</dl><button type="button" (click)="print()">چاپ</button></section>`,
  styles: [`.receipt-preview{border:1px solid var(--app-light-border-color);border-radius:.75rem;background:var(--app-light-bg-secondary);color:var(--app-light-text-primary);padding:1rem;margin-block:1rem;overflow-wrap:anywhere}.receipt-preview dl>div{display:flex;gap:.5rem;flex-wrap:wrap}.receipt-preview dd{margin:0}.receipt-preview button{min-height:44px;background:var(--app-brand-primary);color:var(--app-on-brand);border:0;border-radius:.5rem;padding:.5rem 1rem}@media print{.receipt-preview{border:0;color:var(--app-light-text-primary);background:var(--app-surface)}.receipt-preview button,.receipt-preview p{display:none}}`],
})
export class PrintReceiptComponent {
  @Input({ required: true }) title = '';
  @Input({ required: true }) fields: ReceiptField[] = [];
  private readonly document = inject(DOCUMENT); private readonly host = inject(ElementRef<HTMLElement>); private readonly platform = inject(PLATFORM_ID); private readonly destroy = inject(DestroyRef);
  print(): void {
    if (!isPlatformBrowser(this.platform)) return;
    const cleanup = (): void => { this.document.body.classList.remove('printing-receipt'); this.host.nativeElement.classList.remove('print-active'); window.removeEventListener('afterprint', cleanup); };
    this.document.body.classList.add('printing-receipt'); this.host.nativeElement.classList.add('print-active');
    window.addEventListener('afterprint', cleanup, { once: true });
    this.destroy.onDestroy(cleanup);
    try { window.print(); } catch { cleanup(); }
  }
}
