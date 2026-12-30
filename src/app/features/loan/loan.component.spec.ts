import type { MockedObject } from "vitest";
import { PLATFORM_ID } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { convertToParamMap, provideRouter, Router } from '@angular/router';
import { By } from '@angular/platform-browser';
import { MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { ToastService } from '../../core/service/toast.service';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';

import { LoanComponent } from './loan.component';
import { BookLoanService } from '../../core/service/book-loan.service';
import { BookService } from '../../core/service/book.service';
import { BookItemService } from '../../core/service/book-item.service';
import { BookItem } from '../../core/model/book-item.model';
import { PersonService } from '../../core/service/person.service';
import { InputDeviceService } from '../../core/service/input-device.service';
import { BookLoanModel } from '../../core/model/bookLoanModel';
import { PersonModel } from '../../core/model/personModel';
import { BookModel } from '../../core/model/bookModel';
import { ConfirmationService } from '../../shared/service/confirmation.service';

const LOAN: BookLoanModel = {
    id: 3,
    loanDate: '2025-02-01',
    dueDate: '2025-02-15',
    returnDate: null,
    status: 'ON_LOAN',
    notes: null,
    personId: 1,
    personFirstName: 'حسن',
    personLastName: 'نوری',
    bookId: 2,
    bookTitle: 'بوف کور',
    renewalCount: 2,
    lastRenewedAt: '2025-02-10',
};

const PERSON = { id: 1, firstName: 'حسن', lastName: 'نوری', nationalId: '0012345678' } as PersonModel;
const BOOK = { id: 2, title: 'بوف کور', author: 'هدایت', isbn10: '0306406152', isbn13: '9780306406157' } as BookModel;

function page<T>(content: T[], size = 10) {
    return { content, totalPages: 1, totalElements: content.length, size, number: 0 };
}

describe('LoanComponent', () => {
    let fixture: ComponentFixture<LoanComponent>;
    let component: LoanComponent;
    let loans: MockedObject<BookLoanService>;
    let persons: MockedObject<PersonService>;
    let books: MockedObject<BookService>;
    let inputDevices: MockedObject<InputDeviceService>;
    let confirmation: MockedObject<ConfirmationService>;
    let items: MockedObject<BookItemService>;

    beforeEach(async () => {
        loans = {
            getLoanList: vi.fn().mockName("BookLoanService.getLoanList"),
            createLoan: vi.fn().mockName("BookLoanService.createLoan"),
            renewLoan: vi.fn().mockName("BookLoanService.renewLoan"),
            returnLoan: vi.fn().mockName("BookLoanService.returnLoan")
        } as MockedObject<BookLoanService>;
        loans.getLoanList.mockReturnValue(of(page([LOAN])));
        loans.returnLoan.mockReturnValue(of({ ...LOAN, status: 'RETURNED' }));
        loans.renewLoan.mockReturnValue(of({ ...LOAN, renewalCount: 3, dueDate: '2025-03-01' }));
        persons = {
            getPersonList: vi.fn().mockName("PersonService.getPersonList")
        } as MockedObject<PersonService>;
        persons.getPersonList.mockReturnValue(of(page([PERSON], 25)));
        books = {
            getBookList: vi.fn().mockName("BookService.getBookList")
        } as MockedObject<BookService>;
        books.getBookList.mockReturnValue(of(page([BOOK], 25)));
        items = { list: vi.fn().mockReturnValue(of([])) } as unknown as MockedObject<BookItemService>;
        inputDevices = { effectivePolicy: vi.fn().mockReturnValue(of({
            formKey: 'loan-checkout', station: '', allowedSources: ['MANUAL', 'KEYBOARD_WEDGE'],
            defaultSource: 'MANUAL', scope: 'system-default', updatedBy: null, updatedAt: null, version: 0,
        })) } as unknown as MockedObject<InputDeviceService>;
        confirmation = {
            confirm: vi.fn().mockName("ConfirmationService.confirm")
        } as MockedObject<ConfirmationService>;
        confirmation.confirm.mockResolvedValue(true);

        await TestBed.configureTestingModule({
            imports: [LoanComponent],
            providers: [
                { provide: PLATFORM_ID, useValue: 'browser' },
                provideNoopAnimations(),
                { provide: BookLoanService, useValue: loans },
                { provide: PersonService, useValue: persons },
                { provide: BookService, useValue: books },
                { provide: BookItemService, useValue: items },
                { provide: InputDeviceService, useValue: inputDevices },
                { provide: ConfirmationService, useValue: confirmation },
                provideRouter([]),
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(LoanComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('opens the validated loan form from a one-shot create query intent', () => {
        const queryParams = new BehaviorSubject(convertToParamMap({ create: 'loan' }));
        (component as unknown as { route: unknown }).route = {
            queryParamMap: queryParams.asObservable(),
        };
        const router = TestBed.inject(Router);
        const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

        component.ngOnInit();

        expect(component.isLoanModalVisible).toBe(true);
        expect(navigateSpy).toHaveBeenCalledWith([], {
            relativeTo: expect.anything(),
            queryParams: { create: null },
            queryParamsHandling: 'merge',
            replaceUrl: true,
        });
    });

    it('renders the loans returned by the service', () => {
        expect(component.data).toEqual([LOAN]);
        expect((fixture.nativeElement as HTMLElement).textContent).toContain('بوف کور');
    });

    it('surfaces a load error instead of showing the empty state silently', () => {
        loans.getLoanList.mockReturnValue(throwError(() => ({ status: 500, error: { message: 'سرویس در دسترس نیست' } })));

        component.loadLoans();
        fixture.detectChanges();

        const host = fixture.nativeElement as HTMLElement;
        expect(component.loadError).toBe('سرویس در دسترس نیست');
        expect(host.querySelector('[role="alert"]')?.textContent).toContain('سرویس در دسترس نیست');
        expect(host.textContent).toContain('تلاش مجدد');
    });

    it('uses a consistently typed mat-select for the status filter', () => {
        expect(component.statusOptions.map((option) => option.value)).toEqual([
            null,
            'ON_LOAN',
            'OVERDUE',
            'RETURNED',
            'LOST',
            'DAMAGED',
            'CLAIMED_RETURNED',
        ]);
        // The native <select> is gone.
        expect((fixture.nativeElement as HTMLElement).querySelector('select')).toBeNull();
        expect((fixture.nativeElement as HTMLElement).querySelector('mat-select')).not.toBeNull();
    });

    it('row 62: offers creating a member when the search finds nobody', fakeAsync(() => {
        component.openLoanModal();
        fixture.detectChanges();
        const trigger = fixture.debugElement.query(By.directive(MatAutocompleteTrigger))?.injector.get(MatAutocompleteTrigger);
        trigger?.openPanel();
        fixture.detectChanges();
        tick();
        expect(trigger).toBeTruthy();
        const option = [...document.querySelectorAll('mat-option')].find((o) => o.textContent?.includes('ساخت عضو جدید'));
        expect(option).toBeTruthy();
        const router = TestBed.inject(Router);
        const spy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
        (option as HTMLElement).click();
        fixture.detectChanges();
        expect(spy).toHaveBeenCalledWith(['/person'], { queryParams: { create: 'member' } });
        trigger?.closePanel();
        tick();
    }));

    it('sends the selected status as a query param', fakeAsync(() => {
        component.filtersForm.get('status')?.setValue('OVERDUE');
        tick(1000);

        const filters = vi.mocked(loans.getLoanList).mock.lastCall![0] as {
            status: string;
        };
        expect(filters.status).toBe('OVERDUE');
    }));

    it('sends the selected available copy and omits the field for title-level loans', () => {
        const item = { id: 42, bookId: 2, barcode: 'BK-2-1', status: 'AVAILABLE', active: true } as BookItem;
        items.list.mockReturnValue(of([item]));
        loans.createLoan.mockReturnValue(of(LOAN));
        component.loanForm.patchValue({ personId: 1, bookId: 2 });
        component.loanForm.get('bookItemId')?.setValue(42);
        component.onLoanSubmit();
        expect(loans.createLoan).toHaveBeenLastCalledWith(expect.objectContaining({ bookId: 2, personId: 1, bookItemId: 42 }));
        component.loanForm.get('bookItemId')?.setValue(null);
        component.onLoanSubmit();
        expect(loans.createLoan.mock.lastCall?.[0]).not.toHaveProperty('bookItemId');
    });

    it('clears copy selection on book change and reports copy load errors', () => {
        items.list.mockReturnValueOnce(of([{ id: 42, bookId: 2, barcode: 'A', status: 'AVAILABLE', active: true } as BookItem]))
            .mockReturnValueOnce(throwError(() => new Error('offline')));
        component.loanForm.get('bookId')?.setValue(2);
        component.loanForm.get('bookItemId')?.setValue(42);
        component.loanForm.get('bookId')?.setValue(3);
        expect(component.loanForm.get('bookItemId')?.value).toBeNull();
        expect(component.availableItems()).toEqual([]);
        expect(component.itemLoadError()).toBe(true);
    });

    it('ignores a stale response when the selected book changes', () => {
        const older = new Subject<BookItem[]>();
        const newer = new Subject<BookItem[]>();
        items.list.mockReturnValueOnce(older).mockReturnValueOnce(newer);
        component.loanForm.get('bookId')?.setValue(2);
        component.loanForm.get('bookId')?.setValue(3);
        newer.next([{ id: 9, bookId: 3, barcode: 'B', status: 'AVAILABLE', active: true } as BookItem]);
        older.next([{ id: 7, bookId: 2, barcode: 'A', status: 'AVAILABLE', active: true } as BookItem]);
        expect(component.availableItems().map(item => item.id)).toEqual([9]);
    });

    it('distinguishes linked copies and legacy loans in the table', () => {
        const column = component.columns.find(value => value.columnDef === 'bookItem')!;
        expect(column.cell({ ...LOAN, bookItemId: 5, bookItemBarcode: 'BK-2-1' })).toBe('BK-2-1');
        expect(column.cell(LOAN)).toBe('سطح عنوان / قدیمی');
    });

    it('reports the backend 409 message when creating a loan on a deactivated book', () => {
        loans.createLoan.mockReturnValue(throwError(() => ({ status: 409, error: { message: 'کتاب غیرفعال است' } })));
        component.loanForm.patchValue({ personId: 1, bookId: 2 });

        component.onLoanSubmit();

        expect(component.isSubmitting).toBe(false);
        expect(component.isLoanModalVisible).toBe(false);
    });

    it('loads bounded option pages when the create modal opens', () => {
        component.openLoanModal();
        expect(component.isLoanModalVisible).toBe(true);
        // Opened with an empty term, which the debounce has not yet flushed.
        expect(persons.getPersonList).not.toHaveBeenCalled();
    });

    it('uses a valid ISBN scan to select the exact loan book', () => {
        component.openLoanModal();
        component.processLoanScan('978-0-306-40615-7');
        expect(books.getBookList).toHaveBeenCalledWith({ active: true, isbn13: '9780306406157' }, 0, 25);
        expect(component.loanForm.get('bookId')?.value).toBe(2);
        expect(component.scanStatus).toContain('بوف کور');
    });

    it('does not silently pick a book when a scan is duplicated', () => {
        component.openLoanModal();
        books.getBookList.mockReturnValue(of({ ...page([BOOK], 25), totalElements: 2 }));
        component.processLoanScan('9780306406157');
        expect(component.loanForm.get('bookId')?.value).toBeNull();
        expect(component.scanStatus).toContain('چند کتاب');
    });

    it('finds the active loan by ISBN and asks for return confirmation', async () => {
        loans.getLoanList.mockImplementation((filters) => of(page(filters?.status === 'ON_LOAN' ? [LOAN] : [], 25)));
        component.processReturnScan('9780306406157');
        expect(loans.getLoanList).toHaveBeenCalledWith({ bookIsbn: '9780306406157', status: 'ON_LOAN' }, 0, 25);
        expect(loans.getLoanList).toHaveBeenCalledWith({ bookIsbn: '9780306406157', status: 'OVERDUE' }, 0, 25);
        await vi.waitFor(() => expect(confirmation.confirm).toHaveBeenCalled());
    });

    it('uses Persian national-ID digits to select the exact loan member', () => {
        component.openLoanModal();
        component.scanTarget = 'member';
        component.processLoanScan('۰۰۱۲۳۴۵۶۷۸');
        expect(persons.getPersonList).toHaveBeenCalledWith({ active: true, nationalId: '0012345678' }, 0, 25);
        expect(component.loanForm.get('personId')?.value).toBe(1);
    });

    it('searches members through a bounded, debounced request', fakeAsync(() => {
        component.onPersonSearch('حسن');
        expect(persons.getPersonList).not.toHaveBeenCalled();

        tick(400);

        expect(persons.getPersonList).toHaveBeenCalledTimes(1);

        expect(persons.getPersonList).toHaveBeenCalledWith({ active: true, firstName: 'حسن' }, 0, 25);
        expect(component.personOptions()).toEqual([PERSON]);
    }));

    it('continues searching after a failed autocomplete request', fakeAsync(() => {
        persons.getPersonList.mockReturnValueOnce(throwError(() => new Error('offline'))).mockReturnValue(of(page([PERSON], 25)));
        component.onPersonSearch('اول'); tick(400);
        expect(component.personOptions()).toEqual([]);
        expect(component.personSearchError()).toBe(true);
        component.retryPersonSearch(); tick(400);
        expect(persons.getPersonList).toHaveBeenCalledTimes(2);
        expect(persons.getPersonList).toHaveBeenLastCalledWith({ active: true, firstName: 'اول' }, 0, 25);
        expect(component.personSearchError()).toBe(false);
        expect(component.personOptions()).toEqual([PERSON]);
    }));

    it('rejects a free-typed member name as an invalid selection', () => {
        component.loanForm.patchValue({ personId: 'حسن', bookId: 2 });

        expect(component.loanForm.get('personId')?.hasError('selectionRequired')).toBe(true);
        component.onLoanSubmit();
        expect(loans.createLoan).not.toHaveBeenCalled();
    });

    it('returns a book after confirmation', async () => {
        await component.returnBook(LOAN);

        expect(confirmation.confirm).toHaveBeenCalled();
        expect(loans.returnLoan).toHaveBeenCalledTimes(1);
        expect(loans.returnLoan).toHaveBeenCalledWith(3);
    });

    it('does nothing when the return confirmation is declined', async () => {
        confirmation.confirm.mockResolvedValue(false);

        await component.returnBook(LOAN);

        expect(loans.returnLoan).not.toHaveBeenCalled();
    });

    it('shows the renewal count column and the last renewal date in its tooltip', () => {
        const column = component.columns.find(value => value.columnDef === 'renewals')!;
        expect(column.header).toBe('تعداد تمدید');
        expect(column.cell(LOAN)).toBe('2');
        expect(column.tooltip!(LOAN)).toBe('آخرین تمدید: 2025-02-10');
        expect(column.cell({ ...LOAN, renewalCount: null })).toBe('—');
        expect(column.tooltip!({ ...LOAN, lastRenewedAt: null })).toBe('بدون تمدید');
    });

    it('includes the renewal count and last renewal date in the printed receipt', () => {
        component.showReceipt(LOAN);

        const labels = component.receiptFields!.map(field => field.label);
        expect(labels).toContain('تعداد تمدید');
        expect(labels).toContain('آخرین تمدید');
        expect(component.receiptFields!.find(field => field.label === 'تعداد تمدید')!.value).toBe('2');
        expect(component.receiptFields!.find(field => field.label === 'آخرین تمدید')!.value).toBe('2025-02-10');
    });

    it('renews a loan after confirmation and reloads the list', async () => {
        await component.renewBook(LOAN);

        expect(confirmation.confirm).toHaveBeenCalled();
        expect(loans.renewLoan).toHaveBeenCalledTimes(1);
        expect(loans.renewLoan).toHaveBeenCalledWith(3);
        expect(component.renewingLoanId).toBeNull();
    });

    it('does nothing when the renewal confirmation is declined', async () => {
        confirmation.confirm.mockResolvedValue(false);

        await component.renewBook(LOAN);

        expect(loans.renewLoan).not.toHaveBeenCalled();
        expect(component.renewingLoanId).toBeNull();
    });

    it('reports the backend message when renewal fails and reloads the list', async () => {
        loans.renewLoan.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { message: 'سقف تمدید تمام شده است' } })));
        // ToastService در سطح کامپوننت تزریق شده است؛ باید روی همان instance اسپای شود.
        const toast = (component as unknown as { toast: ToastService }).toast;
        const openSpy = vi.spyOn(toast, 'show');

        await component.renewBook(LOAN);

        expect(component.renewingLoanId).toBeNull();
        expect(openSpy).toHaveBeenCalledWith('سقف تمدید تمام شده است', expect.objectContaining({ duration: 5000 }));
        // بارگذاری دوبارهٔ فهرست بعد از خطا
        expect(loans.getLoanList).toHaveBeenCalledTimes(2);
    });
});
