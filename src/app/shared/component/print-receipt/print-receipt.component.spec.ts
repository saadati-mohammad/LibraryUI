import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { PrintReceiptComponent } from './print-receipt.component';

describe('PrintReceiptComponent (row 70)', () => {
  it('renders loan receipt fields and triggers window.print', () => {
    TestBed.configureTestingModule({ imports: [PrintReceiptComponent] });
    const fixture = TestBed.createComponent(PrintReceiptComponent);
    fixture.componentRef.setInput('title', 'رسید امانت');
    fixture.componentRef.setInput('fields', [
      { label: 'کتاب', value: 'کتاب نمونه' },
      { label: 'سررسید', value: '1405-01-01' },
    ]);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('h2')?.textContent).toContain('رسید امانت');
    expect(host.textContent).toContain('سررسید');
    expect(host.textContent).toContain('1405-01-01');

    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    (host.querySelector('button') as HTMLButtonElement).click();
    expect(printSpy).toHaveBeenCalledOnce();
    printSpy.mockRestore();
  });
});
