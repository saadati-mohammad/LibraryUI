import type { MockedObject } from "vitest";
import { PLATFORM_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { convertToParamMap, provideRouter, Router } from '@angular/router';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ToastService } from '../../core/service/toast.service';
import { BehaviorSubject, of } from 'rxjs';

import { BookComponent } from './book.component';
import { BookService } from '../../core/service/book.service';
import { BookModel } from '../../core/model/bookModel';
import { ConfirmationService } from '../../shared/service/confirmation.service';
import { FilePickerComponent } from '../../shared/component/file-picker/file-picker.component';
import { InputDeviceService } from '../../core/service/input-device.service';
import { CameraBarcodeScannerService } from '../../core/service/camera-barcode-scanner.service';

const BOOK: BookModel = {
    id: 21,
    isbn10: '0-306-40615-2',
    title: 'شازده کوچولو',
    author: 'اگزوپری',
    subject: 'داستان',
    active: true,
    bookCoverFile: 'https://example.test/cover.jpg',
    pageCount: 120,
    copyCount: 3,
};

describe('BookComponent', () => {
    let fixture: ComponentFixture<BookComponent>;
    let component: BookComponent;
    let books: MockedObject<BookService>;
    let confirmation: MockedObject<ConfirmationService>;

    beforeEach(async () => {
        books = {
            getBookList: vi.fn().mockName("BookService.getBookList"),
            addBook: vi.fn().mockName("BookService.addBook"),
            updateBook: vi.fn().mockName("BookService.updateBook"),
            deleteBook: vi.fn().mockName("BookService.deleteBook"),
            importBooksFromExcel: vi.fn().mockName("BookService.importBooksFromExcel"),
            previewBooksFromExcel: vi.fn().mockName("BookService.previewBooksFromExcel")
        } as MockedObject<BookService>;
        books.getBookList.mockReturnValue(of({ content: [BOOK], totalPages: 1, totalElements: 1, size: 10, number: 0 }));
        books.updateBook.mockReturnValue(of(BOOK));
        books.addBook.mockReturnValue(of(BOOK));
        books.deleteBook.mockReturnValue(of(undefined));
        confirmation = {
            confirm: vi.fn().mockName("ConfirmationService.confirm")
        } as MockedObject<ConfirmationService>;
        confirmation.confirm.mockResolvedValue(true);

        await TestBed.configureTestingModule({
            imports: [BookComponent],
            providers: [
                provideNoopAnimations(),
                provideRouter([]),
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: PLATFORM_ID, useValue: 'browser' },
                { provide: BookService, useValue: books },
                { provide: InputDeviceService, useValue: { effectivePolicy: vi.fn().mockReturnValue(of({
                    formKey: 'book-registration', station: '', allowedSources: ['MANUAL', 'KEYBOARD_WEDGE'],
                    defaultSource: 'MANUAL', scope: 'system-default', updatedBy: null, updatedAt: null, version: 0,
                })) } },
                { provide: ConfirmationService, useValue: confirmation },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(BookComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('opens the add-book editor from a one-shot create query intent', () => {
        const queryParams = new BehaviorSubject(convertToParamMap({ create: 'book' }));
        (component as unknown as { route: unknown }).route = {
            queryParamMap: queryParams.asObservable(),
        };
        const router = TestBed.inject(Router);
        const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

        component.ngOnInit();

        expect(component.isBookModalVisible).toBe(true);
        expect(component.currentFormOperation).toBe(component.FormOperationEnum.ADD);
        expect(navigateSpy).toHaveBeenCalledWith([], {
            relativeTo: expect.anything(),
            queryParams: { create: null },
            queryParamsHandling: 'merge',
            replaceUrl: true,
        });
    });

    it('defaults the active filter to true', () => {
        expect(component.bookFiltersForm.get('active')?.value).toBe(true);
        const filters = vi.mocked(books.getBookList).mock.lastCall![0] as {
            active: boolean;
        };
        expect(filters.active).toBe(true);
    });

    it('uses the effective form input policy to control scanner entry points', () => {
        expect(component.isInputSourceAllowed('KEYBOARD_WEDGE')).toBe(true);
        expect(component.isInputSourceAllowed('PHONE_CAMERA')).toBe(false);
    });

    it('row 42: warns when the typed ISBN already belongs to a stored book', async () => {
        component.openBookModal(component.FormOperationEnum.ADD);
        // 9780306406157 is the ISBN-13 equivalent of BOOK.isbn10 (0-306-40615-2).
        component.bookForm.get('isbn13')?.setValue('9780306406157');
        await new Promise(resolve => setTimeout(resolve, 750));
        fixture.detectChanges();

        expect(component.duplicateIsbnBook?.id).toBe(BOOK.id);
        const host = fixture.nativeElement as HTMLElement;
        expect(host.querySelector('.duplicate-isbn-alert')?.textContent).toContain('شازده کوچولو');
        expect(host.querySelector('.duplicate-isbn-action')?.textContent).toContain('افزودن نسخه');
    });

    it('row 42: does not warn for a new ISBN', async () => {
        component.openBookModal(component.FormOperationEnum.ADD);
        component.bookForm.get('isbn13')?.setValue('9786000000001');
        await new Promise(resolve => setTimeout(resolve, 750));

        expect(component.duplicateIsbnBook).toBeNull();
    });

    it('collects unique scans in a bounded review queue without looking them up', () => {
        component.openBookModal(component.FormOperationEnum.ADD);
        component.setReviewBatchMode(true);
        component.barcodeValue = '0-306-40615-2';
        component.lookupScannedIsbn();
        component.barcodeValue = '0306406152';
        component.lookupScannedIsbn();

        expect(component.reviewBatchIsbns).toEqual(['0306406152']);
        expect(component.scanStatus).toContain('از قبل');
        expect(component.isLookingUpMetadata).toBe(false);

        for (let n = 0; n < 49; n++) {
            component.reviewBatchIsbns.push(`9780000000${String(n).padStart(3, '0')}`);
        }
        component.barcodeValue = '0-306-40615-2';
        component.lookupScannedIsbn();
        expect(component.reviewBatchIsbns).toHaveLength(50);
        component.barcodeValue = '9780306406157';
        component.lookupScannedIsbn();
        expect(component.reviewBatchIsbns).toHaveLength(50);
        expect(component.scanStatus).toContain('سقف ۵۰');
    });

    it('keeps automatic registration and review-first scan modes mutually exclusive', () => {
        component.setContinuousScanMode(true);
        expect(component.continuousScanMode).toBe(true);
        expect(component.reviewBatchMode).toBe(false);
        component.setReviewBatchMode(true);
        expect(component.reviewBatchMode).toBe(true);
        expect(component.continuousScanMode).toBe(false);
    });

    it('reports skipped duplicate workbook rows after an import', () => {
        books.previewBooksFromExcel.mockReturnValue(of({
            success: true, preview: true, totalRows: 5, eligible: 3,
            skippedDuplicates: 2, duplicateRows: [4, 8], message: 'preview',
        }));
        books.importBooksFromExcel.mockReturnValue(of({
            success: true, imported: 3, skippedDuplicates: 2, duplicateRows: [4, 8], message: 'ok',
        }));
        const toast = (component as unknown as { toast: ToastService }).toast;
        const open = vi.spyOn(toast, 'show');
        component.excelImportForm.controls.excelFile.setValue(new File(['xlsx'], 'books.xlsx'));

        component.onExcelImportSubmit();
        expect(vi.mocked(books.previewBooksFromExcel)).toHaveBeenCalledWith(expect.any(File));
        expect(component.importPreview?.eligible).toBe(3);
        component.onExcelImportSubmit();

        expect(vi.mocked(books.importBooksFromExcel)).toHaveBeenCalledWith(expect.any(File));
        expect(open).toHaveBeenCalledWith(
            expect.stringContaining('3 کتاب وارد شد و 2 ردیف تکراری نادیده گرفته شد. ردیف‌های تکراری: 4، 8.'),
            expect.objectContaining({ duration: 9000 }),
        );
    });

    it('row 54: pause and zoom controls drive the scanner service and preview', () => {
        const camera = TestBed.inject(CameraBarcodeScannerService);
        const pauseSpy = vi.spyOn(camera, 'pause').mockReturnValue(true);
        const resumeSpy = vi.spyOn(camera, 'resume').mockReturnValue(true);
        component.openBookModal(component.FormOperationEnum.ADD);
        fixture.detectChanges();
        const internal = component as unknown as { isCameraScanning: boolean };
        internal.isCameraScanning = true;
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        const pauseButton = [...el.querySelectorAll('button')].find(b => b.textContent?.includes('توقف موقت')) as HTMLButtonElement;
        expect(pauseButton).toBeTruthy();
        pauseButton.click();
        fixture.detectChanges();
        expect(pauseSpy).toHaveBeenCalled();
        expect(component.cameraPaused).toBe(true);
        const resumeButton = [...el.querySelectorAll('button')].find(b => b.textContent?.includes('ادامه اسکن')) as HTMLButtonElement;
        resumeButton.click();
        fixture.detectChanges();
        expect(resumeSpy).toHaveBeenCalled();
        expect(component.cameraPaused).toBe(false);
        const zoomButton = [...el.querySelectorAll('button')].find(b => b.textContent?.includes('بزرگ‌نمایی')) as HTMLButtonElement;
        zoomButton.click();
        fixture.detectChanges();
        expect(component.cameraZoomed).toBe(true);
        expect(el.querySelector('.camera-viewport.zoomed')).toBeTruthy();
        internal.isCameraScanning = false;
        fixture.detectChanges();
    });

    it('row 54: remembers the chosen camera and gives feedback without throwing', () => {
        component.rememberCamera('device-abc');
        expect(component.rememberedCamera()).toBe('device-abc');
        const internal = component as unknown as { flashCameraSuccess(): void; cameraFlashSuccess: boolean };
        internal.flashCameraSuccess();
        expect(internal.cameraFlashSuccess).toBe(true);
        // second call inside the debounce window must be a no-op, not an error
        internal.flashCameraSuccess();
        expect(internal.cameraFlashSuccess).toBe(true);
    });

    it('row 51: shows the viewfinder with mask, corners and scan line while scanning', () => {
        component.openBookModal(component.FormOperationEnum.ADD);
        fixture.detectChanges();
        const internal = component as unknown as { isCameraScanning: boolean };
        internal.isCameraScanning = true;
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        const viewfinder = el.querySelector('.camera-viewport .viewfinder') as HTMLElement;
        expect(viewfinder).toBeTruthy();
        expect(viewfinder.querySelector('.vf-mask')).toBeTruthy();
        expect(viewfinder.querySelectorAll('.vf-corner').length).toBe(4);
        expect(viewfinder.querySelector('.vf-line')).toBeTruthy();
        internal.isCameraScanning = false;
        fixture.detectChanges();
        expect(el.querySelector('.camera-viewport .viewfinder')).toBeNull();
    });

    it('row 51: flashes green briefly after a successful decode', () => {
        component.openBookModal(component.FormOperationEnum.ADD);
        fixture.detectChanges();
        const internal = component as unknown as { cameraFlashSuccess: boolean };
        internal.cameraFlashSuccess = true;
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        expect(el.querySelector('.camera-viewport .vf-flash')).toBeTruthy();
        internal.cameraFlashSuccess = false;
        fixture.detectChanges();
        expect(el.querySelector('.vf-flash')).toBeNull();
    });

    it('row 53: camera failures are explained with clear Persian messages', () => {
        const internal = component as unknown as { cameraErrorMessage(error: unknown): string };
        expect(internal.cameraErrorMessage({ name: 'NotAllowedError' })).toContain('اجازه');
        expect(internal.cameraErrorMessage({ name: 'NotFoundError' })).toContain('پیدا نشد');
        expect(internal.cameraErrorMessage({ name: 'NotReadableError' })).toContain('برنامهٔ دیگر');
        expect(internal.cameraErrorMessage(new Error('boom'))).toContain('ممکن نشد');
    });

    it('row 53: explains when the camera needs a secure context', async () => {
        const descriptor = Object.getOwnPropertyDescriptor(window, 'isSecureContext');
        Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true });
        try {
            await component.startCameraScan({} as HTMLVideoElement);
            expect(component.scanStatus).toContain('HTTPS');
            expect(component.scanStatus).toContain('امن');
        } finally {
            if (descriptor) Object.defineProperty(window, 'isSecureContext', descriptor);
        }
    });

    it('row 53: explains when the browser has no camera access at all', async () => {
        await component.startCameraScan({} as HTMLVideoElement);
        // jsdom has no mediaDevices, which is exactly the «دوربین نیست» situation.
        expect(component.scanStatus).toContain('دوربین');
        expect(component.isStartingCamera).toBe(false);
    });

    it('row 53: shows a spinner with a status message while the camera starts', () => {
        component.openBookModal(component.FormOperationEnum.ADD);
        fixture.detectChanges();
        const internal = component as unknown as { isStartingCamera: boolean };
        internal.isStartingCamera = true;
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        const status = el.querySelector('.camera-starting[role="status"]') as HTMLElement;
        expect(status).toBeTruthy();
        expect(status.textContent).toContain('در حال آماده‌سازی دوربین');
        expect(el.querySelector('mat-spinner')).toBeTruthy();
        internal.isStartingCamera = false;
        fixture.detectChanges();
        expect(el.querySelector('.camera-starting')).toBeNull();
    });

    it('toggles the camera torch when supported and reports unsupported torch controls', async () => {
        const cameraScanner = TestBed.inject(CameraBarcodeScannerService);
        const switchTorch = vi.spyOn(cameraScanner, 'switchTorch').mockImplementation(async enabled => enabled);
        component.torchSupported = true;
        await component.toggleCameraTorch();
        expect(switchTorch).toHaveBeenCalledWith(true);
        expect(component.torchEnabled).toBe(true);
        await component.toggleCameraTorch();
        expect(switchTorch).toHaveBeenLastCalledWith(false);
        expect(component.torchEnabled).toBe(false);

        component.torchSupported = false;
        await component.toggleCameraTorch();
        expect(component.scanStatus).toContain('پشتیبانی نمی‌شود');
    });

    it('does not arm cover removal just by opening the edit modal', () => {
        component.openBookModal(component.FormOperationEnum.UPDATE, BOOK);

        expect(component.shouldRemoveCover).toBe(false);
        expect(component.hasStoredCover).toBe(true);

        component.onBookSubmit();

        expect(vi.mocked(books.updateBook).mock.lastCall![2]).toBeUndefined();
    });

    it('preserves, changes and unlinks the work without changing the book JSON', () => {
        const linked = { ...BOOK, workId: 12, workTitle: 'اثر' };
        component.openBookModal(component.FormOperationEnum.UPDATE, linked);
        component.onBookSubmit();
        const entity = vi.mocked(books.updateBook).mock.lastCall![1];
        let workId = vi.mocked(books.updateBook).mock.lastCall![3];
        expect(workId).toBeUndefined();
        expect(entity.workId).toBeUndefined();
        component.openBookModal(component.FormOperationEnum.UPDATE, linked);
        component.bookForm.patchValue({ workId: 15 }); component.onBookSubmit();
        [, , , workId] = vi.mocked(books.updateBook).mock.lastCall!;
        expect(workId).toBe(15);
        component.openBookModal(component.FormOperationEnum.UPDATE, linked);
        component.bookForm.patchValue({ workId: null }); component.onBookSubmit();
        [, , , workId] = vi.mocked(books.updateBook).mock.lastCall!;
        expect(workId).toBeNull();
        component.openBookModal(component.FormOperationEnum.UPDATE, BOOK);
        component.onBookSubmit();
        [, , , workId] = vi.mocked(books.updateBook).mock.lastCall!;
        expect(workId).toBeNull(); // backend otherwise creates a work for an unlinked edition
    });

    it('arms cover removal only after the picker clears it', () => {
        component.openBookModal(component.FormOperationEnum.UPDATE, BOOK);
        component.bookForm.patchValue({ bookCoverFile: null });

        expect(component.shouldRemoveCover).toBe(true);

        component.onBookSubmit();

        expect(vi.mocked(books.updateBook).mock.lastCall![2]).toBeNull();
    });

    it('keeps the cover File out of the JSON entity and sends it as the multipart file', () => {
        const file = new File(['x'], 'cover.png', { type: 'image/png' });
        component.openBookModal(component.FormOperationEnum.UPDATE, BOOK);
        component.bookForm.patchValue({ bookCoverFile: file });

        component.onBookSubmit();

        const [, entity, picture] = vi.mocked(books.updateBook).mock.lastCall!;
        expect(picture).toBe(file);
        expect((entity as unknown as Record<string, unknown>)['bookCoverFile']).toBeUndefined();
    });

    it('normalises an empty publication date to null for LocalDate', () => {
        component.openBookModal(component.FormOperationEnum.ADD);
        component.bookForm.patchValue({
            isbn10: '0-306-40615-2',
            title: 'ت',
            author: 'ن',
            subject: 'م',
            publicationDate: '',
        });

        component.onBookSubmit();

        const entity = vi.mocked(books.addBook).mock.lastCall![0] as BookModel;
        expect(entity.publicationDate).toBeNull();
    });

    it('rejects a publication date in the future', () => {
        component.openBookModal(component.FormOperationEnum.ADD);
        const future = new Date();
        future.setFullYear(future.getFullYear() + 1);
        const iso = `${future.getFullYear()}-01-01`;

        component.bookForm.patchValue({ publicationDate: iso });

        expect(component.bookForm.get('publicationDate')?.hasError('notFutureDate')).toBe(true);
        component.onBookSubmit();
        expect(books.addBook).not.toHaveBeenCalled();
    });

    it('renders the accessible file picker inside the cover section', () => {
        component.openBookModal(component.FormOperationEnum.ADD);
        fixture.detectChanges();

        const picker = fixture.debugElement.query((node) => node.componentInstance instanceof FilePickerComponent);
        expect(picker).not.toBeNull();
    });

    it('confirms before deleting and reports success', async () => {
        const deleted = component.deleteBook(BOOK);
        await deleted;

        expect(confirmation.confirm).toHaveBeenCalled();
        expect(books.deleteBook).toHaveBeenCalledTimes(1);
        expect(books.deleteBook).toHaveBeenCalledWith(21);
    });
});
