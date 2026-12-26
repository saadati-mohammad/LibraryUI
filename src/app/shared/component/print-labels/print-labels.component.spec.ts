import { TestBed } from '@angular/core/testing';
import { BookItem } from '../../../core/model/book-item.model';
import { PrintLabelsComponent } from './print-labels.component';

const item = (overrides: Partial<BookItem> = {}): BookItem => ({
  id: 1, bookId: 9, bookTitle: 'کتاب نمونه', barcode: 'ITEM-1001', status: 'AVAILABLE',
  locationCode: 'A-03', conditionNote: null, active: true, ...overrides,
});

describe('PrintLabelsComponent (row 45)', () => {
  it('renders Code128 bars, barcode text, spine location and QR for a selected copy', async () => {
    TestBed.configureTestingModule({ imports: [PrintLabelsComponent] });
    const fixture = TestBed.createComponent(PrintLabelsComponent);
    fixture.componentRef.setInput('items', [item()]);
    fixture.detectChanges(); // flush ngOnChanges before prepare(), as a real click would
    await fixture.componentInstance.prepare();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const label = host.querySelector('.label');
    expect(label).not.toBeNull();
    expect(label?.querySelector('.bars svg')).not.toBeNull();
    expect(label?.querySelector('bdi')?.textContent).toContain('ITEM-1001');
    expect(label?.querySelector('small')?.textContent).toContain('A-03');
    expect(label?.querySelector('img.qr')).not.toBeNull();
    expect(host.textContent).toContain('چاپ برچسب‌ها');
  });

  it('uses EAN-13 bars when the copy barcode is a valid EAN-13', async () => {
    TestBed.configureTestingModule({ imports: [PrintLabelsComponent] });
    const fixture = TestBed.createComponent(PrintLabelsComponent);
    fixture.componentRef.setInput('items', [item({ barcode: '9780306406157' })]);
    await fixture.componentInstance.prepare();
    expect(fixture.componentInstance.labels[0]?.barsSvg).toContain('<svg');
    expect(fixture.componentInstance.labels[0]?.barcode).toBe('9780306406157');
  });

  it('refuses more than 50 copies per print run', async () => {
    TestBed.configureTestingModule({ imports: [PrintLabelsComponent] });
    const fixture = TestBed.createComponent(PrintLabelsComponent);
    fixture.componentRef.setInput('items', Array.from({ length: 51 }, (_, i) => item({ id: i + 1, barcode: `ITEM-${1000 + i}` })));
    await fixture.componentInstance.prepare();
    expect(fixture.componentInstance.error).toContain('حداکثر ۵۰');
    expect(fixture.componentInstance.labels).toEqual([]);
  });
});
