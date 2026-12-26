import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { AfterViewChecked, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Input, OnChanges, PLATFORM_ID, inject } from '@angular/core';
import { BookItem } from '../../../core/model/book-item.model';
import { isValidEan13 } from '../../../core/util/barcode.util';

interface Label { id: number; title: string; barcode: string; location: string; barsSvg: string; qrImage: string; }

/**
 * Printable copy labels (row 45): Code128 bars (EAN-13 when the item barcode is a
 * valid EAN-13), the human-readable barcode, spine location text and a QR fallback.
 * Bulk-feeds from the selected items of the copies page (max 50 per run).
 */
@Component({
  selector: 'app-print-labels', changeDetection: ChangeDetectionStrategy.Eager,
  template: `<section class="preview"><h2>برچسب نسخه‌ها</h2><p>بارکد خطی (Code128 یا EAN-13) و کد QR هر نسخه؛ پیش از چاپ گروهی، اندازهٔ برچسب را با چاپگر خود تطبیق دهید.</p><button type="button" [disabled]="loading || !items.length" (click)="prepare()">{{loading ? 'در حال ساخت…' : 'ساخت پیش‌نمایش'}}</button>@if(error){<p role="alert">{{error}}</p>}@if(labels.length){<button type="button" (click)="print()">چاپ برچسب‌ها</button><div class="labels">@for(label of labels;track label.id){<article class="label"><strong>{{label.title}}</strong><span class="bars" [attr.data-label-id]="label.id" role="img" [attr.aria-label]="'بارکد نسخه ' + label.barcode"></span><bdi>{{label.barcode}}</bdi><small>{{label.location}}</small><img class="qr" [src]="label.qrImage" [alt]="'کد QR نسخه ' + label.barcode"></article>}</div>}</section>`,
  styles: [`.preview{margin-block:1rem;padding:1rem;border:1px solid var(--app-light-border-color);border-radius:.75rem;background:var(--app-light-bg-secondary);color:var(--app-light-text-primary)}button{min-height:44px;padding:.5rem 1rem;margin:.25rem;border:0;border-radius:.5rem;background:var(--app-brand-primary);color:var(--app-on-brand)}.labels{display:flex;gap:.75rem;flex-wrap:wrap;margin-block:1rem}.label{width:190px;min-height:190px;padding:.5rem;border:1px solid var(--app-light-text-secondary);text-align:center;display:flex;flex-direction:column;align-items:center;gap:.25rem;overflow-wrap:anywhere}.label .bars svg{max-width:100%;height:auto}.label .qr{width:56px;height:56px}.label small{font-size:.8rem}@media print{.preview{border:0;background:white;color:black}.preview>h2,.preview>p,.preview>button{display:none}.labels{gap:4mm}.label{break-inside:avoid}}`],
})
export class PrintLabelsComponent implements OnChanges, AfterViewChecked {
  @Input({ required: true }) items: BookItem[] = [];
  private readonly document = inject(DOCUMENT); private readonly host = inject(ElementRef<HTMLElement>); private readonly platform = inject(PLATFORM_ID); private readonly destroy = inject(DestroyRef);
  labels: Label[] = []; loading = false; error = ''; private revision = 0;
  ngOnChanges(): void { this.revision++; this.labels = []; this.error = ''; }
  // [innerHTML] would strip the generated <svg> through the HTML sanitizer, so the
  // JsBarcode markup (library-generated, no user data) is mounted directly instead.
  ngAfterViewChecked(): void {
    if (!this.labels.length) return;
    const slots = this.host.nativeElement.querySelectorAll('.bars[data-label-id]');
    slots.forEach((slot: Element) => {
      if (slot.querySelector('svg')) return;
      const label = this.labels.find(candidate => String(candidate.id) === slot.getAttribute('data-label-id'));
      if (label) slot.innerHTML = label.barsSvg;
    });
  }
  async prepare(): Promise<void> {
    if (this.loading || !this.items.length) return;
    if (this.items.length > 50) { this.error = 'حداکثر ۵۰ نسخه در هر نوبت انتخاب کنید.'; return; }
    const revision = this.revision; const items = [...this.items]; this.loading = true; this.error = ''; this.labels = [];
    try {
      const [{ default: JsBarcode }, QRCode] = await Promise.all([import('jsbarcode'), import('qrcode')]);
      const labels = await Promise.all(items.map(async item => this.buildLabel(item, JsBarcode, QRCode)));
      if (!this.destroy.destroyed && revision === this.revision) this.labels = labels;
    } catch { if (!this.destroy.destroyed && revision === this.revision) this.error = 'ساخت برچسب ممکن نشد.'; }
    finally { if (!this.destroy.destroyed) this.loading = false; }
  }
  private async buildLabel(
    item: BookItem,
    JsBarcode: (element: Element, value: string, options: Record<string, unknown>) => unknown,
    QRCode: { toDataURL(text: string, options: Record<string, unknown>): Promise<string> },
  ): Promise<Label> {
    const svg = this.document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const format = isValidEan13(item.barcode) ? 'EAN13' : 'CODE128';
    JsBarcode(svg, item.barcode, { format, width: 1.6, height: 36, displayValue: false, margin: 0 });
    return {
      id: item.id,
      title: item.bookTitle || 'کتاب',
      barcode: item.barcode,
      location: item.locationCode || '',
      barsSvg: new XMLSerializer().serializeToString(svg),
      qrImage: await QRCode.toDataURL(item.barcode, { width: 160, margin: 1, errorCorrectionLevel: 'M' }),
    };
  }
  print(): void {
    if (!isPlatformBrowser(this.platform) || !this.labels.length) return;
    const cleanup = (): void => { this.document.body.classList.remove('printing-receipt'); this.host.nativeElement.classList.remove('print-active'); window.removeEventListener('afterprint', cleanup); };
    this.document.body.classList.add('printing-receipt'); this.host.nativeElement.classList.add('print-active'); window.addEventListener('afterprint', cleanup, { once: true }); this.destroy.onDestroy(cleanup);
    try { window.print(); } catch { cleanup(); }
  }
}
