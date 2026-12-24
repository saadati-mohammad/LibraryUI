import { Router } from '@angular/router';
import { isPlatformBrowser } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, PLATFORM_ID, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { LoanFormFactory } from './loan-form.factory';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { catchError, finalize, of, debounceTime, forkJoin, Observable, Subject, switchMap } from 'rxjs';
import { BookLoanFilterModel, BookLoanModel, CreateLoanRequest, LoanStatus } from '../../core/model/bookLoanModel';
import { BookModel } from '../../core/model/bookModel';
import { BookItem } from '../../core/model/book-item.model';
import { BookItemService } from '../../core/service/book-item.service';
import { PersonModel } from '../../core/model/personModel';
import { BookLoanService } from '../../core/service/book-loan.service';
import { BookService } from '../../core/service/book.service';
import { PersonService } from '../../core/service/person.service';
import { InputDeviceService } from '../../core/service/input-device.service';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { isValidIsbn, normalizeIsbn } from '../../core/util/isbn.util';
import { ListComponent, TableColumn } from '../../shared/component/list/list.component';
import { PrintReceiptComponent, ReceiptField } from '../../shared/component/print-receipt/print-receipt.component';
import { ModalComponent } from '../../shared/component/modal/modal.component';
import { ConfirmationService } from '../../shared/service/confirmation.service';
import { PagedFilterPage } from '../../shared/component/paged-filter-page';
import { KeyboardWedgeScannerDirective } from '../../shared/directive/keyboard-wedge-scanner.directive';
import type { InputDeviceRuntimeProfile, InputFormPolicy } from '../../core/model/input-device.model';

/** Bounded autocomplete page size — never fetch a thousand rows to fill a picker. */
const SEARCH_PAGE_SIZE = 25;

/** Debounce for the type-ahead searches (ms). */
const SEARCH_DEBOUNCE_MS = 300;


@Component({
  selector: 'app-loan',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatAutocompleteModule,
    MatFormFieldModule,
    MatSelectModule,
    MatInputModule,
    MatIconModule,
    MatButtonModule,
    MatTooltipModule,
    MatMenuModule,
    MatProgressSpinnerModule,
    MatExpansionModule,
    MatCheckboxModule,
    MatCardModule,
    MatSnackBarModule,
    ListComponent,
    ModalComponent,
    PrintReceiptComponent,
    KeyboardWedgeScannerDirective,
],
  templateUrl: './loan.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./loan.component.css'],
})
export class LoanComponent extends PagedFilterPage<BookLoanModel> implements OnInit {
  tableTitle = 'لیست امانت‌ها';
  receiptFields: ReceiptField[] | null = null;
  showReceipt(loan: BookLoanModel): void { this.receiptFields = [{ label: 'شناسه امانت', value: String(loan.id) }, { label: 'کتاب', value: loan.bookTitle || 'نامشخص' }, { label: 'عضو', value: `${loan.personFirstName || ''} ${loan.personLastName || ''}`.trim() || 'نامشخص' }, { label: 'بارکد نسخه', value: loan.bookItemBarcode || 'ثبت نشده' }, { label: 'تاریخ امانت', value: loan.loanDate || 'نامشخص' }, { label: 'سررسید', value: loan.dueDate || 'نامشخص' }, { label: 'تاریخ بازگشت', value: loan.returnDate || 'ثبت نشده' }, { label: 'تعداد تمدید', value: loan.renewalCount != null ? String(loan.renewalCount) : '—' }, { label: 'آخرین تمدید', value: loan.lastRenewedAt || '—' }, { label: 'وضعیت', value: loan.status }]; }
  columns: TableColumn[] = [];

  // Modal & Form state
  isLoanModalVisible = false;
  loanForm: FormGroup;
  isSubmitting = false;
  scanValue = '';
  scanStatus = '';
  scannerInputAllowed = true;
  returnScannerAllowed = true;
  private checkoutInputPolicy: InputFormPolicy | null = null;
  private returnInputPolicy: InputFormPolicy | null = null;
  returnScanValue = '';
  returnScanStatus = '';
  scanTarget: 'book' | 'member' = 'book';

  // Bounded type-ahead option lists for the create form.
  readonly personOptions = signal<PersonModel[]>([]);
  readonly bookOptions = signal<BookModel[]>([]);
  readonly availableItems = signal<BookItem[]>([]);
  readonly isLoadingItems = signal(false);
  readonly itemLoadError = signal(false);
  private readonly itemBookId$ = new Subject<number | null>();
  readonly isSearchingPersons = signal(false);
  readonly isSearchingBooks = signal(false);
  readonly personSearchError = signal(false);
  readonly bookSearchError = signal(false);
  private lastPersonSearch = '';
  private lastBookSearch = '';

  /** Status filter options — typed so the control value cannot mix `null` and strings. */
  readonly statusOptions: { value: LoanStatus | null; label: string }[] = [
    { value: null, label: 'همه' },
    { value: 'ON_LOAN', label: 'در امانت' },
    { value: 'OVERDUE', label: 'دیرکرد' },
    { value: 'RETURNED', label: 'بازگشتی' },
  ];

  // Pagination & Loading state
  /** Persian message of the last failed list request (previously swallowed silently). */
  loadError: string | null = null;

  // Filtering
  filtersForm: FormGroup;

  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly personSearch$ = new Subject<string>();
  private readonly bookSearch$ = new Subject<string>();

  private formFactory = inject(LoanFormFactory);
  private loanService = inject(BookLoanService);
  private personService = inject(PersonService);
  private bookService = inject(BookService);
  private readonly bookItems = inject(BookItemService);
  private inputDevices = inject(InputDeviceService);
  private snackBar = inject(MatSnackBar);
  private confirmation = inject(ConfirmationService);
  private platformId = inject(PLATFORM_ID);

  constructor() {
    super();
    this.loanForm = this.formFactory.createLoanForm();
    this.filtersForm = this.formFactory.createFiltersForm();
  }

  ngOnInit(): void {
    this.setupTableColumns();
    this.itemBookId$.pipe(
      switchMap(bookId => {
        this.loanForm.get('bookItemId')?.setValue(null);
        this.availableItems.set([]); this.itemLoadError.set(false); this.isLoadingItems.set(false);
        if (typeof bookId !== 'number' || !Number.isSafeInteger(bookId) || bookId <= 0) return of([] as BookItem[]);
        this.isLoadingItems.set(true);
        return this.bookItems.list(bookId).pipe(catchError(() => { this.itemLoadError.set(true); return of([] as BookItem[]); }));
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(items => { this.availableItems.set(items.filter(item => item.active && item.status === 'AVAILABLE')); this.isLoadingItems.set(false); });
    this.loanForm.get('bookId')?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(value => this.itemBookId$.next(typeof value === 'number' ? value : null));
    this.loadLoans();

    // `takeUntilDestroyed` replaces the subscription that previously leaked for the whole
    // lifetime of the SPA after the route was left.
    this.watchFilters(this.filtersForm);
    this.inputDevices.effectivePolicy('loan-return').subscribe({
      next: policy => {
        this.returnInputPolicy = policy;
        this.returnScannerAllowed = policy.allowedSources.includes('KEYBOARD_WEDGE') || !!this.returnWedgeProfile;
      },
      error: () => { this.returnScannerAllowed = true; },
    });

    this.wireSearch(this.personSearch$, this.personOptions, this.isSearchingPersons, this.personSearchError, (term) =>
      this.personService.getPersonList(
        { active: true, ...(term ? { firstName: term } : {}) },
        0,
        SEARCH_PAGE_SIZE,
      ),
    );
    this.wireSearch(this.bookSearch$, this.bookOptions, this.isSearchingBooks, this.bookSearchError, (term) =>
      this.bookService.getBookList(
        { active: true, ...(term ? { title: term } : {}) },
        0,
        SEARCH_PAGE_SIZE,
      ),
    );
  }

  setupTableColumns(): void {
    this.columns = [
      { columnDef: 'bookTitle', header: 'عنوان کتاب', cell: (el: BookLoanModel) => el.bookTitle, cellClass: () => 'emphasize' },
      { columnDef: 'work', header: 'اثر', cell: (el: BookLoanModel) => el.workTitle ? `${el.workTitle}${el.workId != null ? ' · ' + el.workId : ''}` : (el.workId != null ? `شناسه ${el.workId}` : '---') },
      { columnDef: 'bookItem', header: 'نسخه', cell: (el: BookLoanModel) => el.bookItemBarcode || (el.bookItemId != null ? `شناسه ${el.bookItemId}` : 'سطح عنوان / قدیمی') },
      { columnDef: 'personName', header: 'نام عضو', cell: (el: BookLoanModel) => `${el.personFirstName} ${el.personLastName}` },
      { columnDef: 'loanDate', header: 'تاریخ امانت', cell: (el: BookLoanModel) => el.loanDate },
      { columnDef: 'dueDate', header: 'تاریخ سررسید', cell: (el: BookLoanModel) => el.dueDate },
      { columnDef: 'returnDate', header: 'تاریخ بازگشت', cell: (el: BookLoanModel) => el.returnDate || '---' },
      {
        columnDef: 'status', header: 'وضعیت',
        cell: (el: BookLoanModel) => this.translateStatus(el.status),
        badgeClass: (el: BookLoanModel) => `status-badge ${this.getStatusClass(el.status)}`
      },
      {
        // آخرین تمدید در tooltip سلول می‌نشیند تا عرض جدول بیش از حد باز نشود.
        columnDef: 'renewals', header: 'تعداد تمدید',
        cell: (el: BookLoanModel) => el.renewalCount != null ? String(el.renewalCount) : '—',
        tooltip: (el: BookLoanModel) => el.lastRenewedAt ? `آخرین تمدید: ${el.lastRenewedAt}` : 'بدون تمدید',
      },
    ];
  }

  loadLoans(): void {
    this.isLoadingTable = true;
    this.loadError = null;
    const filters: BookLoanFilterModel = this.filtersForm.value;

    this.loanService.getLoanList(filters, this.currentPage, this.pageSize)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.data = response.content;
          this.totalElements = response.totalElements;
          this.isLoadingTable = false;
        },
        error: (error: unknown) => {
          // Previously this handler only flipped the loading flag, so a failed request was
          // indistinguishable from "no loans" for the operator.
          this.data = [];
          this.totalElements = 0;
          this.loadError = this.describeError(error);
          this.isLoadingTable = false;
        },
      });
  }

  protected override reloadPage(): void { this.loadLoans(); }

  applyFilters(): void {
    this.resetPageAndReload();
  }

  resetFilters(): void {
    this.filtersForm.reset({ status: null });
    this.applyFilters();
  }

  openLoanModal(): void {
    this.loanForm.reset({ personId: null, bookId: null, bookItemId: null, notes: '' });
    this.isLoanModalVisible = true;
    this.scanValue = '';
    this.scanStatus = '';
    this.inputDevices.effectivePolicy('loan-checkout').subscribe({
      next: policy => {
        this.checkoutInputPolicy = policy;
        this.scannerInputAllowed = policy.allowedSources.includes('KEYBOARD_WEDGE') || !!this.checkoutWedgeProfile;
      },
      // Manual entry remains available when the policy service cannot be reached.
      error: () => { this.scannerInputAllowed = true; },
    });
    // Seed both pickers with a bounded first page; the user types to narrow further.
    this.onPersonSearch('');
    this.onBookSearch('');
  }

  onLoanModalClose(): void {
    this.isLoanModalVisible = false;
  }

  onPersonSearch(term: string): void {
    this.lastPersonSearch = term ?? '';
    this.personSearch$.next(this.lastPersonSearch);
  }

  onBookSearch(term: string): void {
    this.lastBookSearch = term ?? '';
    this.bookSearch$.next(this.lastBookSearch);
  }

  retryPersonSearch(): void { this.personSearch$.next(this.lastPersonSearch); }

  retryBookSearch(): void { this.bookSearch$.next(this.lastBookSearch); }

  processLoanScan(value = this.scanValue): void {
    const scanned = value.trim();
    this.scanValue = '';
    this.scanStatus = '';
    if (this.scanTarget === 'book') {
      const isbn = normalizeIsbn(scanned);
      if (!isValidIsbn(isbn)) {
        this.scanStatus = 'شابک معتبر نیست؛ شابک کتاب را دوباره اسکن کنید.';
        return;
      }
      this.bookService.getBookList({ active: true, ...(isbn.length === 10 ? { isbn10: isbn } : { isbn13: isbn }) }, 0, SEARCH_PAGE_SIZE)
        .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: result => {
            const matches = result.content.filter(book => normalizeIsbn((isbn.length === 10 ? book.isbn10 : book.isbn13) ?? '') === isbn);
            if (matches.length !== 1 || result.totalElements > 1 || typeof matches[0]?.id !== 'number') {
              this.scanStatus = matches.length || result.totalElements > 1 ? 'چند کتاب با این شابک پیدا شد؛ کتاب را دستی انتخاب کنید.' : 'کتابی با این شابک پیدا نشد.';
              return;
            }
            this.bookOptions.set([...this.bookOptions().filter(book => book.id !== matches[0].id), matches[0]]);
            this.loanForm.get('bookId')?.setValue(matches[0].id);
            this.scanStatus = `کتاب «${matches[0].title ?? ''}» انتخاب شد.`;
          },
          error: () => { this.scanStatus = 'جست‌وجوی کتاب انجام نشد؛ اتصال شبکه را بررسی کنید یا کتاب را دستی انتخاب کنید.'; },
        });
      return;
    }
    const nationalId = scanned.replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
      .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
    if (!/^\d{10}$/.test(nationalId)) {
      this.scanStatus = 'کد ملی عضو باید ۱۰ رقم باشد.';
      return;
    }
    this.personService.getPersonList({ active: true, nationalId }, 0, SEARCH_PAGE_SIZE)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: result => {
          const matches = result.content.filter(person => person.nationalId === nationalId);
          if (matches.length !== 1 || result.totalElements > 1 || typeof matches[0]?.id !== 'number') {
            this.scanStatus = matches.length || result.totalElements > 1 ? 'چند عضو با این کد ملی پیدا شد؛ عضو را دستی انتخاب کنید.' : 'عضوی با این کد ملی پیدا نشد.';
            return;
          }
          this.personOptions.set([...this.personOptions().filter(person => person.id !== matches[0].id), matches[0]]);
          this.loanForm.get('personId')?.setValue(matches[0].id);
          this.scanStatus = `عضو «${matches[0].firstName ?? ''} ${matches[0].lastName ?? ''}» انتخاب شد.`;
        },
        error: () => { this.scanStatus = 'جست‌وجوی عضو انجام نشد؛ اتصال شبکه را بررسی کنید یا عضو را دستی انتخاب کنید.'; },
      });
  }

  get checkoutWedgeProfile(): InputDeviceRuntimeProfile | null {
    return this.checkoutInputPolicy?.deviceProfiles?.find(profile => profile.typeKey === 'KEYBOARD_WEDGE') ?? null;
  }

  get returnWedgeProfile(): InputDeviceRuntimeProfile | null {
    return this.returnInputPolicy?.deviceProfiles?.find(profile => profile.typeKey === 'KEYBOARD_WEDGE') ?? null;
  }

  handleCheckoutWedgeScan(value: string): void {
    this.scanValue = value;
    this.processLoanScan();
  }

  handleReturnWedgeScan(value: string): void {
    this.returnScanValue = value;
    this.processReturnScan();
  }

  processReturnScan(value = this.returnScanValue): void {
    const isbn = normalizeIsbn(value.trim());
    this.returnScanValue = '';
    this.returnScanStatus = '';
    if (!isValidIsbn(isbn)) {
      this.returnScanStatus = 'شابک معتبر نیست؛ برای بازگشت، شابک کتاب را اسکن کنید.';
      return;
    }
    forkJoin([
      this.loanService.getLoanList({ bookIsbn: isbn, status: 'ON_LOAN' }, 0, SEARCH_PAGE_SIZE),
      this.loanService.getLoanList({ bookIsbn: isbn, status: 'OVERDUE' }, 0, SEARCH_PAGE_SIZE),
    ]).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ([onLoan, overdue]) => {
        const activeLoans = [...onLoan.content, ...overdue.content];
        if (activeLoans.length !== 1 || onLoan.totalElements + overdue.totalElements > 1) {
          this.returnScanStatus = activeLoans.length || onLoan.totalElements + overdue.totalElements
            ? 'برای این شابک چند امانت فعال پیدا شد؛ از فهرست، امانت درست را انتخاب کنید.'
            : 'امانت فعالی با این شابک پیدا نشد.';
          return;
        }
        this.returnScanStatus = `امانت «${activeLoans[0].bookTitle}» پیدا شد؛ تأیید بازگشت را بررسی کنید.`;
        void this.returnBook(activeLoans[0]);
      },
      error: () => { this.returnScanStatus = 'جست‌وجوی امانت انجام نشد؛ اتصال شبکه را بررسی کنید یا از فهرست استفاده کنید.'; },
    });
  }

  /** ردیف ۶۲ — وقتی عضوی پیدا نشد، ساخت عضو جدید از همان جستجو. */
  goCreateMember(): void {
    void this.router.navigate(['/person'], { queryParams: { create: 'member' } });
  }

  formatPerson = (value: number | string | null): string => {
    if (typeof value !== 'number') {
      return '';
    }
    const person = this.personOptions().find((candidate) => candidate.id === value);
    return person ? `${person.firstName ?? ''} ${person.lastName ?? ''}`.trim() : '';
  };

  formatBook = (value: number | string | null): string => {
    if (typeof value !== 'number') {
      return '';
    }
    const book = this.bookOptions().find((candidate) => candidate.id === value);
    return book ? `${book.title ?? ''}${book.author ? ` — ${book.author}` : ''}` : '';
  };

  retryItemLoad(): void {
    const bookId: unknown = this.loanForm.get('bookId')?.value;
    if (typeof bookId === 'number') this.itemBookId$.next(bookId);
  }

  onLoanSubmit(): void {
    if (this.loanForm.invalid) {
      this.loanForm.markAllAsTouched();
      return;
    }

    const raw = this.loanForm.getRawValue() as CreateLoanRequest;
    if (raw.bookItemId != null && !this.availableItems().some(item => item.id === raw.bookItemId && item.bookId === raw.bookId)) {
      this.notify('نسخهٔ انتخاب‌شده برای این کتاب در دسترس نیست؛ دوباره انتخاب کنید.');
      return;
    }
    this.isSubmitting = true;
    const request: CreateLoanRequest = { personId: raw.personId, bookId: raw.bookId, notes: raw.notes,
      ...(raw.bookItemId != null ? { bookItemId: raw.bookItemId } : {}) };

    this.loanService.createLoan(request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.notify('امانت با موفقیت ثبت شد.');
        this.isSubmitting = false;
        this.isLoanModalVisible = false;
        this.loadLoans();
      },
      error: (err: unknown) => {
        this.notify(this.describeError(err, 'خطا در ثبت امانت. ممکن است کتاب در دسترس نباشد.'));
        this.isSubmitting = false;
      },
    });
  }

  renewingLoanId: number | null = null;
  async renewBook(loan: BookLoanModel): Promise<void> {
    if (this.renewingLoanId !== null) return;
    this.renewingLoanId = loan.id;
    const confirmed = await this.confirmation.confirm({ title: 'تمدید امانت', message: `امانت «${loan.bookTitle}» تمدید شود؟ سررسید و امکان تمدید را سامانه بررسی می‌کند.`, confirmLabel: 'تمدید' });
    if (!confirmed || this.destroyRef.destroyed) { this.renewingLoanId = null; return; }
    this.loanService.renewLoan(loan.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: updated => { this.renewingLoanId = null; this.notify(`امانت تمدید شد؛ سررسید: ${updated.dueDate}`); this.loadLoans(); },
      error: error => { this.renewingLoanId = null; this.notify(apiErrorMessage(error, 'تمدید امانت انجام نشد.')); this.loadLoans(); },
    });
  }

  async returnBook(loan: BookLoanModel): Promise<void> {
    const confirmed = await this.confirmation.confirm({
      title: 'ثبت بازگشت کتاب',
      message: `آیا از ثبت بازگشت کتاب "${loan.bookTitle}" توسط "${loan.personFirstName} ${loan.personLastName}" مطمئن هستید؟`,
      confirmLabel: 'ثبت بازگشت',
    });
    if (!confirmed) {
      return;
    }
    this.loanService.returnLoan(loan.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.notify('کتاب با موفقیت بازگردانده شد.');
        this.loadLoans();
      },
      error: (err: unknown) => {
        this.notify(this.describeError(err, 'خطا در ثبت بازگشت کتاب.'));
      },
    });
  }

  // --- Helper methods for display ---
  getStatusClass(status: string): string {
    switch (status) {
      case 'ON_LOAN': return 'status-on-loan';
      case 'RETURNED': return 'status-returned';
      case 'OVERDUE': return 'status-overdue';
      default: return '';
    }
  }

  translateStatus(status: string): string {
    switch (status) {
      case 'ON_LOAN': return 'در امانت';
      case 'RETURNED': return 'بازگشتی';
      case 'OVERDUE': return 'دیرکرد';
      default: return status;
    }
  }

  // --- Internals ------------------------------------------------------------

  /**
   * Wires one type-ahead: debounce, switch to the bounded request (cancelling the previous
   * one), and tear the whole chain down with the component.
   */
  private wireSearch<T>(
    trigger: Subject<string>,
    target: { set(value: T[]): void },
    loading: { set(value: boolean): void },
    searchError: { set(value: boolean): void },
    fetch: (term: string) => Observable<{ content: T[] }>,
  ): void {
    trigger
      .pipe(
        debounceTime(SEARCH_DEBOUNCE_MS),
        switchMap((term) => {
          loading.set(true);
          searchError.set(false);
          return fetch(term.trim()).pipe(
            catchError(() => {
              searchError.set(true);
              return of({ content: [] as T[] });
            }),
            finalize(() => loading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (response) => {
          target.set(response.content ?? []);
          loading.set(false);
        },
        error: () => {
          target.set([]);
          loading.set(false);
        },
      });
  }

  private notify(message: string, action = 'بستن'): void {
    if (isPlatformBrowser(this.platformId)) {
      this.snackBar.open(message, action, { duration: 5000, direction: 'rtl' });
    }
  }

  /** Surfaces the backend's error envelope, including the new 409 business conflicts. */
  private describeError(error: unknown, fallback = 'خطای غیرمنتظره. لطفاً دوباره تلاش کنید.'): string {
    const httpError = error as { error?: { message?: string }; message?: string; status?: number };
    if (httpError?.status === 409) {
      return httpError.error?.message || 'این عملیات با وضعیت فعلی کتاب یا عضو در تضاد است.';
    }
    if (httpError?.status === 403) {
      return httpError.error?.message || 'شما اجازه انجام این عملیات را ندارید.';
    }
    return httpError?.error?.message || httpError?.message || fallback;
  }
}
