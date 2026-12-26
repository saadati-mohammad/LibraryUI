import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { BookItemsComponent } from './book-items.component';
import { BookItem } from '../../core/model/book-item.model';
import { BookItemService } from '../../core/service/book-item.service';
import { BatchOperationsService } from '../../core/service/batch-operations.service';
import { BookService } from '../../core/service/book.service';
import { ConfirmationService } from '../../shared/service/confirmation.service';

const available: BookItem = { id: 7, bookId: 2, bookTitle: 'کتاب', barcode: 'BK-2-1', status: 'AVAILABLE', active: true, locationCode: 'A', conditionNote: null };

describe('BookItemsComponent', () => {
  let fixture: ComponentFixture<BookItemsComponent>;
  let items: { list: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn>; updateStatus: ReturnType<typeof vi.fn>; reconcile: ReturnType<typeof vi.fn> };
  let confirm: ReturnType<typeof vi.fn>;
  let batch: { updateStatus: ReturnType<typeof vi.fn>; updateLocation: ReturnType<typeof vi.fn> };
  beforeEach(() => {
    items = { list: vi.fn().mockReturnValue(of([available])), create: vi.fn().mockReturnValue(of(available)), updateStatus: vi.fn().mockReturnValue(of(available)), reconcile: vi.fn().mockReturnValue(of([available])) };
    confirm = vi.fn().mockResolvedValue(true);
    batch = { updateStatus: vi.fn().mockReturnValue(of({ updated: 1 })), updateLocation: vi.fn().mockReturnValue(of({ updated: 1 })) };
    TestBed.configureTestingModule({ imports: [BookItemsComponent], providers: [provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '2' }) } } },
      { provide: BookItemService, useValue: items },
      { provide: BookService, useValue: { getBookById: vi.fn().mockReturnValue(of({ id: 2, title: 'کتاب', copyCount: 3 })) } },
      { provide: ConfirmationService, useValue: { confirm } },
      { provide: BatchOperationsService, useValue: batch },
    ] });
    fixture = TestBed.createComponent(BookItemsComponent); fixture.detectChanges();
  });
  afterEach(() => fixture.destroy());
  it('loads copies, creates a trimmed barcode and refreshes the list', () => {
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('BK-2-1');
    fixture.componentInstance.barcode = ' BK-2-2 ';
    fixture.componentInstance.create();
    expect(items.create).toHaveBeenCalledWith({ bookId: 2, barcode: 'BK-2-2' });
    expect(items.list).toHaveBeenCalledTimes(2);
  });
  it('requires confirmation before reconciliation', async () => {
    confirm.mockResolvedValueOnce(false);
    await fixture.componentInstance.reconcile();
    expect(items.reconcile).not.toHaveBeenCalled();
    await fixture.componentInstance.reconcile();
    expect(items.reconcile).toHaveBeenCalledWith(2);
  });
  it('refuses manual status changes for loaned items', () => {
    fixture.componentInstance.drafts[7] = 'AVAILABLE';
    fixture.componentInstance.update({ ...available, status: 'ON_LOAN' });
    expect(items.updateStatus).not.toHaveBeenCalled();
  });
  it('row 46: applies bulk status and location to the selected copies', () => {
    const component = fixture.componentInstance;
    component.toggleLabel(available, true);
    component.batchStatus = 'IN_REPAIR';
    component.applyBatchStatus();
    expect(batch.updateStatus).toHaveBeenCalledWith([7], 'IN_REPAIR');

    component.toggleLabel(available, true);
    component.batchLocation = 'قفسهٔ B-۳';
    component.applyBatchLocation();
    expect(batch.updateLocation).toHaveBeenCalledWith([7], 'قفسهٔ B-۳');
    // The success path reloads the list and clears the label selection.
    expect(component.selectedCount).toBe(0);
  });

  it('row 121: disabled main buttons carry a visible reason', () => {
    const el = fixture.nativeElement as HTMLElement;
    // No copy selected yet → the label button is disabled with its reason shown.
    const labelBtn = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('آماده‌سازی برچسب‌ها'))!;
    expect(labelBtn.disabled).toBe(true);
    expect(el.textContent).toContain('دست‌کم یک نسخه انتخاب کنید');
    // An unchanged status draft explains why its save button stays disabled.
    expect(el.textContent).toContain('تغییری انتخاب نشده است.');
    // Busy state swaps the submit label so the reason is on the button itself.
    fixture.componentInstance.saving = true;
    fixture.detectChanges();
    const submit = el.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    expect(submit.textContent).toContain('در حال ذخیره…');
    fixture.componentInstance.saving = false;
    fixture.detectChanges();
    expect(submit.textContent).toContain('ثبت نسخه');
  });

  it('offers retry when loading fails without pretending the list is empty', () => {
    items.list.mockReturnValueOnce(throwError(() => new Error('offline')));
    fixture.componentInstance.load(); fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('دریافت کتاب یا نسخه‌ها انجام نشد');
    fixture.componentInstance.load(); fixture.detectChanges();
    expect(fixture.componentInstance.error).toBe('');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('BK-2-1');
  });
});
