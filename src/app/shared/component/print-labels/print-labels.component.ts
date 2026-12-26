import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Input, OnChanges, PLATFORM_ID, inject } from '@angular/core';
import { BookItem } from '../../../core/model/book-item.model';
interface Label { id: number; title: string; barcode: string; location: string; image: string; }
@Component({
  selector: 'app-print-labels', changeDetection: ChangeDetectionStrategy.Eager,
  template: `<section class="preview"><h2>برچسب نسخه‌ها</h2><p>کد QR متن بارکد نسخه را حمل می‌کند؛ قبل از استفاده، سازگاری با اسکنر و اندازهٔ چاپ را بررسی کنید.</p><button type="button" [disabled]="loading || !items.length" (click)="prepare()">{{loading ? 'در حال ساخت…' : 'ساخت پیش‌نمایش'}}</button>@if(error){<p role="alert">{{error}}</p>}@if(labels.length){<button type="button" (click)="print()">چاپ برچسب‌ها</button><div class="labels">@for(label of labels;track label.id){<article class="label"><strong>{{label.title}}</strong><img [src]="label.image" [alt]="'کد QR نسخه ' + label.barcode"><bdi>{{label.barcode}}</bdi><small>{{label.location}}</small></article>}</div>}</section>`,
  styles: [`.preview{margin-block:1rem;padding:1rem;border:1px solid var(--app-light-border-color);border-radius:.75rem;background:var(--app-light-bg-secondary);color:var(--app-light-text-primary)}button{min-height:44px;padding:.5rem 1rem;margin:.25rem;border:0;border-radius:.5rem;background:var(--app-brand-primary);color:white}.labels{display:flex;gap:.75rem;flex-wrap:wrap;margin-block:1rem}.label{width:180px;min-height:180px;padding:.5rem;border:1px solid var(--app-light-text-secondary);text-align:center;display:flex;flex-direction:column;align-items:center;overflow-wrap:anywhere}.label img{width:100px;height:100px}.label small{font-size:.8rem}@media print{.preview{border:0;background:white;color:black}.preview>h2,.preview>p,.preview>button{display:none}.labels{gap:4mm}.label{break-inside:avoid}}`],
})
export class PrintLabelsComponent implements OnChanges {
  @Input({ required: true }) items: BookItem[] = [];
  private readonly document = inject(DOCUMENT); private readonly host = inject(ElementRef<HTMLElement>); private readonly platform = inject(PLATFORM_ID); private readonly destroy = inject(DestroyRef);
  labels: Label[] = []; loading = false; error = ''; private revision = 0;
  ngOnChanges(): void { this.revision++; this.labels = []; this.error = ''; }
  async prepare(): Promise<void> {
    if (this.loading || !this.items.length) return;
    if (this.items.length > 50) { this.error = 'حداکثر ۵۰ نسخه در هر نوبت انتخاب کنید.'; return; }
    const revision = this.revision; const items = [...this.items]; this.loading = true; this.error = ''; this.labels = [];
    try {
      const QRCode = await import('qrcode');
      const labels = await Promise.all(items.map(async item => ({ id: item.id, title: item.bookTitle || 'کتاب', barcode: item.barcode, location: item.locationCode || '', image: await QRCode.toDataURL(item.barcode, { width: 160, margin: 1, errorCorrectionLevel: 'M' }) })));
      if (!this.destroy.destroyed && revision === this.revision) this.labels = labels;
    } catch { if (!this.destroy.destroyed && revision === this.revision) this.error = 'ساخت کد QR ممکن نشد.'; }
    finally { if (!this.destroy.destroyed) this.loading = false; }
  }
  print(): void {
    if (!isPlatformBrowser(this.platform) || !this.labels.length) return;
    const cleanup = (): void => { this.document.body.classList.remove('printing-receipt'); this.host.nativeElement.classList.remove('print-active'); window.removeEventListener('afterprint', cleanup); };
    this.document.body.classList.add('printing-receipt'); this.host.nativeElement.classList.add('print-active'); window.addEventListener('afterprint', cleanup, { once: true }); this.destroy.onDestroy(cleanup);
    try { window.print(); } catch { cleanup(); }
  }
}
