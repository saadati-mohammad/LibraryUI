import { CommonModule, isPlatformBrowser } from "@angular/common";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { Component, DestroyRef, inject, Input, OnDestroy, OnInit, PLATFORM_ID, ChangeDetectionStrategy, signal } from "@angular/core";
import { ReactiveFormsModule, FormGroup, FormBuilder } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { MatMenuModule } from "@angular/material/menu";
import { MatSelectModule } from "@angular/material/select";
import { MatTooltipModule } from "@angular/material/tooltip";
import { Observable, Subscription, catchError, debounceTime, interval, of, switchMap } from "rxjs";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { BookFilterModel, BookModel } from "../../core/model/bookModel";
import { BookService } from "../../core/service/book.service";
import { WorkService } from '../../core/service/work.service';
import { Work } from '../../core/model/work.model';
import { ExcelImportResult, PaginatedResponse } from "../../core/model/paginated-response.model";
import { ListComponent, TableColumn } from "../../shared/component/list/list.component";
import { ModalComponent } from "../../shared/component/modal/modal.component";
import { MatProgressSpinnerModule } from "@angular/material/progress-spinner";
import { MatExpansionModule } from '@angular/material/expansion';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ToastService } from '../../core/service/toast.service';
import { CatalogAuthorityService, type AuthorityKind } from '../../core/service/catalog-authority.service';
import { AutocompleteComponent } from '../../ui/autocomplete/autocomplete.component';
import { SelectComponent } from '../../ui/select/select.component';
import { FormDraftService } from '../../core/service/form-draft.service';
import { focusFirstInvalid } from '../../core/util/form-focus.util';
import { apiErrorMessage, applyApiFieldErrors } from '../../core/util/api-error.util';
import { type UnsavedChangesAware } from '../../core/guard/unsaved-changes.guard';
import { MatCardModule } from "@angular/material/card";
import { ImageLoaderService } from "../../core/service/image-loader.service";
import { downloadUrl, EXCEL_FILE_RULES, IMAGE_FILE_RULES, storedImageToFile } from "../../shared/util/file.util";
import { ConfirmationService } from "../../shared/service/confirmation.service";
import { DateInputComponent } from "../../shared/component/date-input/date-input.component";
import { FilePickerComponent } from "../../shared/component/file-picker/file-picker.component";
import { BookMetadata, BookMetadataService } from "../../core/service/book-metadata.service";
import { PhoneBarcodeRelayService, PhoneScannerSession } from "../../core/service/phone-barcode-relay.service";
import { isValidIsbn, isbn13To10, isbn10To13, normalizeIsbn } from "../../core/util/isbn.util";
import { formatFaNumber, normalizeFaInput } from "../../core/util/persian-text.util";
import { PagedFilterPage } from '../../shared/component/paged-filter-page';
import { BookFormFactory, todayIso } from './book-form.factory';
import { InputDeviceService } from '../../core/service/input-device.service';
import { CameraBarcodeScannerService } from '../../core/service/camera-barcode-scanner.service';
import type { InputDeviceRuntimeProfile, InputFormPolicy } from '../../core/model/input-device.model';
import { isKeyboardWedgeAllowed, keyboardWedgeProfileFor } from '../../core/util/input-device-policy.util';
import { FaIconComponent } from '../../ui/icon/icon.component';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { AccordionComponent } from '../../shared/component/accordion/accordion.component';
import { ScannerInputComponent } from '../../shared/component/scanner-input/scanner-input.component';
import { StepperComponent, StepperStep } from '../../shared/component/stepper/stepper.component';
import { ExcelImportPreviewComponent } from '../../shared/component/excel-import-preview/excel-import-preview.component';

type BookFilterKey = 'title' | 'author' | 'subject' | 'isbn10' | 'isbn13' | 'translator' | 'publisher' | 'language' | 'deweyDecimal' | 'congressClassification' | 'librarySection' | 'shelfCode' | 'active' | 'publicationDate' | 'pageCount' | 'copyCount';
interface BookFilterChip { key: BookFilterKey; label: string; value: string; }

export enum FormOperation {
  ADD = 'ADD',
  UPDATE = 'UPDATE',
  VIEW = 'VIEW' // اضافه کردن حالت مشاهده
}


/** Row 106: static language suggestions (no authority endpoint for languages). */
const BOOK_LANGUAGES = ['فارسی', 'انگلیسی', 'عربی', 'فرانسوی', 'آلمانی', 'روسی', 'ترکی استانبولی', 'اردو', 'پشتو', 'کردی', 'ترکمنی', 'اسپانیایی', 'ایتالیایی', 'ژاپنی', 'چینی'];
@Component({
  selector: 'app-book',
  standalone: true,
  imports: [FaIconComponent, InlineAlertComponent, AccordionComponent, SelectComponent, 
    AutocompleteComponent,
    ReactiveFormsModule,
    CommonModule,
    RouterLink,
    MatFormFieldModule,
    MatSelectModule,
    MatInputModule,
    MatButtonModule,
    MatTooltipModule,
    MatMenuModule,
    MatProgressSpinnerModule,
    MatExpansionModule,
    MatCheckboxModule,
    MatSlideToggleModule,
    MatCardModule,
    
    ListComponent,
    ModalComponent,
    DateInputComponent,
    FilePickerComponent,
    ScannerInputComponent,
    StepperComponent,
    ExcelImportPreviewComponent,
  ],
  templateUrl: './book.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./book.component.css']
})
export class BookComponent extends PagedFilterPage<BookModel> implements OnInit, OnDestroy, UnsavedChangesAware {
  @Input() isSlaveMode = false;

  tableTitle = 'لیست کتاب‌ها';
  columns: TableColumn[] = [];

  isBookModalVisible = false;
  readonly bookFormStep = signal<0 | 1>(0);
  readonly bookFormSteps: StepperStep[] = [
    { label: 'شناسه و اطلاعات پایه', description: 'بارکد، شابک، عنوان و نویسنده' },
    { label: 'چاپ و نگهداری', description: 'ناشر، تعداد نسخه، محل و جلد' },
  ];
  bookForm: FormGroup;
  isSubmitting = false;
  bookListError = '';
  /** Persian message emitted by the cover picker (type/size rejection). */
  fileError: string | null = null;
  /**
   * Legacy inline cover value from a response (URL or base64). Normally null now: the API
   * no longer serialises the bytes and the image comes from the loader instead.
   */
  currentCoverUrl: string | null = null;
  /** Whether the record being edited has a stored cover (`hasCover`). */
  hasStoredCover = false;
  /** Set only when the operator cleared the picker of a record that had a cover. */
  private coverRemovalArmed = false;
  private coverRemovalSubscription?: Subscription;
  private bookListSubscription?: Subscription;

  /** Upper bounds for the two date controls (publication ≤ today). */
  readonly today = todayIso();
  readonly imageRules = IMAGE_FILE_RULES;
  readonly excelRules = EXCEL_FILE_RULES;

  currentFormOperation: FormOperation = FormOperation.ADD;
  private currentEditingBookId: number | null = null;

  override pageSizeOptions: number[] = [5, 10, 25, 50, 100];
  /** Server sort from the list headers (rows 31/119); '' restores the id default. */
  private listSort = '';
  sortParam(): string { return this.listSort || 'id,desc'; }
  openAddBookModal(): void { this.openBookModal(this.FormOperationEnum.ADD); }
  onListSort(event: { sortKey: string; direction: 'asc' | 'desc' | '' }): void {
    this.listSort = event.direction ? `${event.sortKey},${event.direction}` : '';
    this.currentPage = 0;
    this.loadBooks();
  }

  bookFiltersForm: FormGroup;
  filterPanelOpenState = false;

  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly bookForms = inject(BookFormFactory);
  private readonly workService = inject(WorkService);
  private workSearchSubscription?: Subscription;
  private metadataLookupSubscription?: Subscription;
  private metadataLookupRequestId = 0;
  originalWorkId: number | null = null;
  workResults: Work[] = [];
  workQuery = '';
  workPage = 0;
  workTotalPages = 0;
  workLoading = false;
  workError = false;
  currentWorkTitle = '';

  get selectedWorkInResults(): boolean { return this.workResults.some(work => work.id === this.bookForm.get('workId')?.value); }

  searchWorks(page = 0): void {
    this.workSearchSubscription?.unsubscribe();
    this.workLoading = true; this.workError = false;
    this.workSearchSubscription = this.workService.list(this.workQuery.trim(), page, 10, 'title,asc')
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: result => { this.workResults = result.content; this.workPage = result.number; this.workTotalPages = result.totalPages; this.workLoading = false; },
        error: () => { this.workResults = []; this.workLoading = false; this.workError = true; },
      });
  }


  // مربوط به بارگذاری اکسل
  isExcelImportModalVisible = false;
  isImporting = false;
  importError: string | null = null;
  importPreview: ExcelImportResult | null = null;
  private previewedImportFile: File | null = null;
  private importRequestVersion = 0;
  excelFilePath = 'book-import-template.xlsx'; // مسیر فایل اکسل


  private fb = inject(FormBuilder);
  private bookService = inject(BookService);
  private imageLoader = inject(ImageLoaderService);
  private toast = inject(ToastService);
  private readonly authorities = inject(CatalogAuthorityService);

  /** Row 106: combobox loaders for the editor's authority-backed fields. */
  readonly authorSuggestions = (query: string) => this.authorities.search('authors', query);
  readonly publisherSuggestions = (query: string) => this.authorities.search('publishers', query);
  readonly subjectSuggestions = (query: string) => this.authorities.search('subjects', query);
  readonly languageSuggestions = (query: string) => of(
    BOOK_LANGUAGES.filter(name => !query || normalizeFaInput(name).toLowerCase().includes(query.toLowerCase())),
  );

  /** Row 42: existing book found by the typed ISBN while adding; null when none. */
  duplicateIsbnBook: BookModel | null = null;
  private lastIsbnChecked = '';

  onAuthorityCreate(kind: AuthorityKind, name: string): void {
    this.authorities.create(kind, name).subscribe({
      error: () => this.toast.error('ثبت پدیدآور جدید ناموفق بود؛ نام همچنان در فرم نگه داشته شد.'),
    });
  }
  private readonly formDrafts = inject(FormDraftService);
  private confirmation = inject(ConfirmationService);
  private readonly metadata = inject(BookMetadataService);
  private readonly inputDevices = inject(InputDeviceService);
  private readonly cameraScanner = inject(CameraBarcodeScannerService);
  private readonly phoneBarcodeRelay = inject(PhoneBarcodeRelayService);
  private platformId = inject(PLATFORM_ID);

  barcodeValue = '';
  inputPolicy: InputFormPolicy | null = null;
  catalogSearchQuery = '';
  scanStatus: string | null = null;
  /** ردیف ۵۱ — فلش سبز کوتاه هنگام موفقیت اسکن دوربین. */
  cameraFlashSuccess = false;
  private cameraFlashTimer: ReturnType<typeof setTimeout> | null = null;
  isLookingUpMetadata = false;
  isStartingCamera = false;
  isCameraScanning = false;
  cameraDevices: MediaDeviceInfo[] = [];
  selectedCameraId = '';
  torchSupported = false;
  torchEnabled = false;
  continuousScanMode = false;
  /** Review-first alternative to automatic continuous registration. */
  reviewBatchMode = false;
  private lastCameraIsbn: string | null = null;
  private emptyCameraFrames = 0;
  metadataCandidates: BookMetadata[] = [];
  metadataSelectionOpen = false;
  phoneScannerSession: PhoneScannerSession | null = null;
  phoneScannerUrl = '';
  private phoneScannerPoll?: Subscription;
  private phoneScannerCreateSubscription?: Subscription;
  private phoneSessionRequestId = 0;
  private lastPhoneScanSequence = 0;
  private readonly completedScans = new Set<string>();
  private readonly pendingBatchIsbns: string[] = [];
  readonly reviewBatchIsbns: string[] = [];
  private isReviewingBatchItem = false;

  constructor() {
    super();
    this.bookForm = this.bookForms.createEditorForm();
    this.bookFiltersForm = this.bookForms.createFiltersForm();
    // Row 120: persist in-progress create drafts so a refresh or accidental
    // navigation does not lose a long book-registration form.
    this.bookForm.valueChanges.pipe(debounceTime(600), takeUntilDestroyed(this.destroyRef)).subscribe(value => {
      if (this.isBookModalVisible && this.currentFormOperation === FormOperation.ADD && this.bookForm.dirty) {
        this.formDrafts.save('book-add', value);
      }
    });
  }

  ngOnInit(): void {
    this.setupTableColumns();
    this.loadBooks();
    this.inputDevices.effectivePolicy('book-registration').subscribe({
      next: policy => { this.inputPolicy = policy; },
      error: () => { this.inputPolicy = null; },
    });

    this.watchFilters(this.bookFiltersForm);
    this.watchIsbnDuplicates();

    // Command-palette create action: open the real editor, then consume the one-shot query.
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      if (params.get('create') !== 'book' || this.isBookModalVisible) return;
      this.openAddBookModal();
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { create: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
  }

  /** Row 42: debounced duplicate-ISBN lookup for the add-book form. */
  private watchIsbnDuplicates(): void {
    for (const kind of ['isbn10', 'isbn13'] as const) {
      this.bookForm.get(kind)?.valueChanges.pipe(
        debounceTime(600),
        takeUntilDestroyed(this.destroyRef),
      ).subscribe(() => this.checkDuplicateIsbn(kind));
    }
  }

  private checkDuplicateIsbn(kind: 'isbn10' | 'isbn13'): void {
    if (this.currentFormOperation !== FormOperation.ADD) {
      this.duplicateIsbnBook = null;
      return;
    }
    const raw = String(this.bookForm.get(kind)?.value ?? '');
    const digits = normalizeIsbn(raw);
    const expectedLength = kind === 'isbn13' ? 13 : 10;
    if (digits.length !== expectedLength || digits === this.lastIsbnChecked) {
      if (digits.length !== expectedLength) this.duplicateIsbnBook = null;
      return;
    }
    this.lastIsbnChecked = digits;
    const filters = kind === 'isbn13' ? { isbn13: digits } : { isbn10: digits };
    this.bookService.getBookList(filters as Partial<BookFilterModel>, 0, 5).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: page => {
        this.duplicateIsbnBook = page.content.find(book => {
          const c13 = normalizeIsbn(book.isbn13 ?? '');
          const c10 = normalizeIsbn(book.isbn10 ?? '');
          return c13 === digits || c10 === digits
            || (digits.length === 10 && isbn10To13(digits) === c13)
            || (digits.length === 13 && isbn13To10(digits) === c10);
        }) ?? null;
      },
      error: () => { this.duplicateIsbnBook = null; },
    });
  }

  isInputSourceAllowed(source: string): boolean {
    const allowed = this.inputPolicy?.allowedSources;
    if (!allowed) return true;
    if (source === 'KEYBOARD_WEDGE') return isKeyboardWedgeAllowed(this.inputPolicy);
    return allowed.includes(source);
  }

  get keyboardWedgeProfile(): InputDeviceRuntimeProfile | null {
    return keyboardWedgeProfileFor(this.inputPolicy);
  }

  handleKeyboardWedgeScan(value: string): void {
    this.barcodeValue = value;
    this.lookupScannedIsbn();
  }

  ngOnDestroy(): void {
    this.stopCameraScan();
    this.closePhoneScannerSession();
    this.coverRemovalSubscription?.unsubscribe();
    this.workSearchSubscription?.unsubscribe();
    // Release the object URLs for every cover this page loaded.
    [...this.imageLoader.covers.keys()].forEach((id) => this.imageLoader.forget('cover', id));
  }

  setupTableColumns(): void {
    this.columns = [
      {
        columnDef: 'bookCover',
        header: 'جلد',
        isImageColumn: true,
        // The DTO never carried the bytes; the cover is served by GET /api/book/{id}/cover
        // and cached by `ImageLoaderService`. `hasCover` gates the request, so a book with
        // no cover renders the placeholder without a wasted round trip.
        imageSrc: (element: BookModel) =>
          element.hasCover && element.id !== undefined
            ? this.imageLoader.getCached('cover', element.id)
            : null,
        defaultImage: './assets/pics/default-pic.png', // تصویر پیش‌فرض مخصوص کتاب
        cell: (element: BookModel) => `جلد کتاب ${element.title}` // برای متن alt
      },
      { columnDef: 'title', header: 'عنوان کتاب', sortKey: 'title', cell: (element: BookModel) => `${element.title}`, cellClass: () => 'emphasize' },
      { columnDef: 'work', header: 'اثر', cell: (element: BookModel) => element.workTitle ? `${element.workTitle}${element.workId != null ? ' · ' + element.workId : ''}` : (element.workId != null ? `شناسه ${element.workId}` : '---') },
      { columnDef: 'author', header: 'نویسنده', sortKey: 'author', cell: (element: BookModel) => `${element.author}`, cellClass: () => 'emphasize' },
      { columnDef: 'translator', header: 'مترجم', cell: (element: BookModel) => `${element.translator || '---'}`, cellClass: () => 'emphasize' },
      { columnDef: 'subject', header: 'موضوع', cell: (element: BookModel) => `${element.subject || '---'}` },
      { columnDef: 'isbn10', header: 'شابک ۱۰', cell: (element: BookModel) => `${element.isbn10 || '---'}` },
      { columnDef: 'isbn13', header: 'شابک ۱۳', cell: (element: BookModel) => `${element.isbn13 || '---'}` },
      { columnDef: 'publisher', header: 'ناشر', cell: (element: BookModel) => `${element.publisher || '---'}` },
      { columnDef: 'publicationYear', header: 'سال انتشار', sortKey: 'publicationDate', numeric: true, cell: (element: BookModel) => element.publicationDate ? `${element.publicationDate.slice(0, 4)}` : '---' },
      { columnDef: 'copyCount', header: 'نسخه‌ها', numeric: true, cell: (element: BookModel) => element.copyCount != null ? `${element.copyCount}` : '---' },
      { columnDef: 'availability', header: 'موجودی', numeric: true, cell: (element: BookModel) => element.availableCopies != null && element.copyCount != null ? `${element.availableCopies} از ${element.copyCount}` : element.copyCount != null ? `${element.copyCount}` : '---' },
      { columnDef: 'location', header: 'محل', cell: (element: BookModel) => [element.librarySection, element.shelfCode, element.rowNumbers, element.columnNumber].filter(Boolean).join(' · ') || '---' },
      { columnDef: 'deweyDecimal', header: 'رده دیویی', cell: (element: BookModel) => `${element.deweyDecimal || '---'}` },
      { columnDef: 'active', header: 'وضعیت', cell: (element: BookModel) => element.active ? 'فعال' : 'غیرفعال', badgeClass: (element: BookModel) => element.active ? 'status-badge status-active' : 'status-badge status-inactive' }
    ];
  }

  loadBooks(): void {
    this.bookListSubscription?.unsubscribe();
    this.bookListError = '';
    this.isLoadingTable = true;
    const filters: BookFilterModel = { ...this.bookFiltersForm.value };
    // Row 125: normalize Persian/Arabic-script input before it reaches the API.
    for (const key of ['title', 'author', 'translator', 'publisher', 'subject', 'description', 'summary', 'language', 'edition', 'librarySection', 'shelfCode'] as const) {
      const value = filters[key];
      if (typeof value === 'string' && value) filters[key] = normalizeFaInput(value);
    }
    if (filters.isbn10) filters.isbn10 = normalizeIsbn(filters.isbn10);
    if (filters.isbn13) filters.isbn13 = normalizeIsbn(filters.isbn13);
    const cleanFilters: Partial<BookFilterModel> = {};
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== null && value !== undefined && value !== '' && !(typeof value === 'number' && isNaN(value))) {
        (cleanFilters as Record<string, unknown>)[key] = value;
      }
    });

    this.bookListSubscription = this.bookService.getBookList(cleanFilters, this.currentPage, this.pageSize, this.sortParam())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
      next: (response: PaginatedResponse<BookModel>) => {
        this.bookListError = '';
        this.data = response.content.map(book => ({
          ...book,
        }));
        this.totalElements = response.totalElements;
        this.isLoadingTable = false;
        // Covers are not part of the DTO: fetch the ones this page actually has. The
        // request goes through HttpClient, so the bearer token is attached (a plain
        // <img src="/api/..."> would 401).
        this.imageLoader.preloadCovers(
          this.data.filter((book) => book.hasCover && book.id !== undefined).map((book) => book.id as number),
        );
      },
      error: (err) => {
        console.error('Error loading books:', err);
        this.bookListError = apiErrorMessage(err, 'فهرست کتاب‌ها دریافت نشد؛ اتصال یا دسترسی را بررسی کنید.');
        this.data = [];
        this.totalElements = 0;
        this.isLoadingTable = false;
      }
    });
  }

  dismissBookListError(): void { this.bookListError = ''; }

  protected override reloadPage(): void { this.loadBooks(); }

  /** Keep active catalogue filters visible when the advanced panel is collapsed. */
  get activeBookFilterChips(): BookFilterChip[] {
    const filters = this.bookFiltersForm.getRawValue() as BookFilterModel;
    const definitions: Array<{ key: Exclude<BookFilterKey, 'active' | 'pageCount' | 'copyCount'>; label: string }> = [
      { key: 'title', label: 'عنوان' },
      { key: 'author', label: 'نویسنده' },
      { key: 'subject', label: 'موضوع' },
      { key: 'isbn10', label: 'شابک ۱۰' },
      { key: 'isbn13', label: 'شابک ۱۳' },
      { key: 'translator', label: 'مترجم' },
      { key: 'publisher', label: 'ناشر' },
      { key: 'language', label: 'زبان' },
      { key: 'deweyDecimal', label: 'ردهٔ دیویی' },
      { key: 'congressClassification', label: 'ردهٔ کنگره' },
      { key: 'librarySection', label: 'بخش کتابخانه' },
      { key: 'shelfCode', label: 'قفسه' },
      { key: 'publicationDate', label: 'تاریخ انتشار' },
    ];
    const chips: BookFilterChip[] = definitions.flatMap(({ key, label }) => {
      const raw = filters[key];
      const value = typeof raw === 'string' ? raw.trim() : '';
      return value ? [{ key, label, value }] : [];
    });
    for (const [key, label] of [['pageCount', 'تعداد صفحه'], ['copyCount', 'تعداد نسخه']] as const) {
      const raw = filters[key];
      if (raw !== null && raw !== undefined && raw !== '') {
        chips.push({ key, label, value: formatFaNumber(Number(raw)) });
      }
    }
    if (filters.active === false) chips.push({ key: 'active', label: 'وضعیت', value: 'غیرفعال' });
    else if (filters.active === null) chips.push({ key: 'active', label: 'وضعیت', value: 'همه' });
    return chips;
  }

  removeBookFilter(key: BookFilterKey): void {
    const control = this.bookFiltersForm.get(key);
    if (!control) return;
    const empty = key === 'active' ? true
      : key === 'pageCount' || key === 'copyCount' ? null : '';
    control.setValue(empty, { emitEvent: false });
    control.markAsPristine();
    control.markAsUntouched();
    this.bookFiltersForm.updateValueAndValidity({ emitEvent: false });
    this.applyFilters();
  }

  applyFilters(): void {
    if (this.bookFiltersForm.invalid) {
      this.bookFiltersForm.markAllAsTouched();
      if (isPlatformBrowser(this.platformId)) {
        focusFirstInvalid(document.querySelector('main') ?? document);
      }
      this.toast.show('تعداد صفحه و تعداد نسخه باید در بازهٔ مجاز باشند.', { duration: 3500 });
      return;
    }
    this.resetPageAndReload();
    this.filterPanelOpenState = false;
  }

  resetFilters(): void {
    this.bookFiltersForm.reset({
      title: '', author: '', translator: '', publisher: '', isbn10: '', isbn13: '',
      description: '', deweyDecimal: '', congressClassification: '', subject: '', summary: '',
      publicationDate: null, pageCount: null, language: '', edition: '', active: true, copyCount: null,
      librarySection: '', shelfCode: '', rowNumbers: '', columnNumber: '', positionNote: ''
    });
    this.resetPageAndReload();
    this.filterPanelOpenState = false;
  }


  /**
   * Row 41: the editor is split into identity/metadata and publication/holding details.
   * Keep the controls mounted in the DOM (via [hidden]) so reactive validation,
   * autocomplete state and saved drafts survive moving between steps.
   */
  goToBookFormStep(step: number): void {
    if (step !== 0 && step !== 1) return;
    if (step === 0) {
      this.bookFormStep.set(0);
      return;
    }
    if (this.currentFormOperation === FormOperation.VIEW) return;

    const requiredFields = ['title', 'subject', 'author'] as const;
    for (const name of requiredFields) {
      const control = this.bookForm.get(name);
      control?.markAsTouched();
      control?.updateValueAndValidity();
    }
    const isbn10 = this.bookForm.get('isbn10');
    const isbn13 = this.bookForm.get('isbn13');
    isbn10?.markAsTouched();
    isbn13?.markAsTouched();
    this.bookForm.updateValueAndValidity();

    const missingRequiredField = requiredFields.some(name => this.bookForm.get(name)?.invalid);
    const invalidIsbn = this.bookForm.hasError('isbnRequired')
      || isbn10?.hasError('isbnChecksum') === true
      || isbn13?.hasError('isbnChecksum') === true;
    if (missingRequiredField || invalidIsbn) {
      if (isPlatformBrowser(this.platformId)) {
        focusFirstInvalid(document.querySelector('app-modal') ?? document);
      }
      this.toast.show('برای ادامه، عنوان، نویسنده، موضوع و دست‌کم یک شابک معتبر را وارد کنید.', { duration: 3500 });
      return;
    }

    // Camera/phone scanner controls belong to the first stage. Release their resources
    // before hiding the panel so a hidden video cannot keep decoding in the background.
    this.stopCameraScan();
    this.closePhoneScannerSession();
    this.bookFormStep.set(1);
  }

  openBookModal(operation: FormOperation, book?: BookModel): void {
    this.bookFormStep.set(0);
    this.closePhoneScannerSession();
    this.stopCameraScan();
    this.bookForm.enable();
    this.currentFormOperation = operation;
    this.duplicateIsbnBook = null;
    this.lastIsbnChecked = '';
    this.appliedMetadataFields = [];
    this.bookForm.reset({ active: true, bookCoverFile: null });
    if (operation === FormOperation.ADD) {
      const draft = this.formDrafts.load<Record<string, unknown>>('book-add');
      if (draft) {
        this.bookForm.patchValue(draft);
        this.toast.info('پیش‌نویس ذخیره‌شدهٔ فرم بازیابی شد.');
      }
    }
    this.fileError = null;
    this.currentEditingBookId = null;
    this.originalWorkId = book?.workId ?? null;
    this.currentWorkTitle = book?.workTitle ?? '';
    this.workQuery = ''; this.workResults = []; this.workPage = 0; this.workTotalPages = 0; this.workError = false;
    this.searchWorks();
    this.currentCoverUrl = null;
    this.hasStoredCover = false;
    this.barcodeValue = '';
    this.continuousScanMode = false;
    this.reviewBatchMode = false;
    this.lastCameraIsbn = null;
    this.emptyCameraFrames = 0;
    this.scanStatus = null;
    this.metadataCandidates = [];
    this.completedScans.clear();
    this.pendingBatchIsbns.length = 0;
    this.reviewBatchIsbns.length = 0;

    if ((operation === FormOperation.UPDATE || operation === FormOperation.VIEW) && book) {
      this.currentEditingBookId = book.id ?? null;
      // Omit the binary/file field from the form patch; it is handled separately below.
      const bookDetailsToPatch: Partial<BookModel> = { ...book };
      delete bookDetailsToPatch.bookCoverFile;
      this.bookForm.patchValue(bookDetailsToPatch);
      // The cover control is pre-filled only when the API handed back an actual File or a
      // base64 payload that can be reconstructed into one. A plain URL cannot: rebuilding
      // a File from it fails, which would leave the control `null` and make merely opening
      // the edit modal look like "the operator cleared the cover".
      const existingFile = this.coverToFile(book.bookCoverFile);
      this.bookForm.patchValue({ bookCoverFile: existingFile });

      // The authoritative "this record has an image" signal is the DTO flag; the fetch is
      // what actually makes it visible (the bytes are never part of the response body).
      this.hasStoredCover = book.hasCover === true || book.bookCoverFile != null;

      if (book.bookCoverFile) {
        try {
          // اگر رشته است
          if (typeof book.bookCoverFile === 'string') {
            const isBase64 = book.bookCoverFile.startsWith('data:image') || book.bookCoverFile.length > 100;
            this.currentCoverUrl = isBase64
              ? book.bookCoverFile.startsWith('data:image')
                ? book.bookCoverFile
                : `data:image/jpeg;base64,${book.bookCoverFile}`
              : book.bookCoverFile; // URL ساده

            // اگر آرایه بایت هست
          } else if (Array.isArray(book.bookCoverFile) || book.bookCoverFile instanceof Uint8Array) {
            const byteArray = new Uint8Array(book.bookCoverFile as ArrayLike<number>);
            const blob = new Blob([byteArray], { type: 'image/jpeg' });
            const reader = new FileReader();

            reader.onload = () => {
              this.currentCoverUrl = reader.result as string;
            };

            reader.readAsDataURL(blob);
          }

        } catch (error) {
          console.error('❌ خطا در تبدیل عکس:', error);
          this.currentCoverUrl = null;
        }
      }
      if (operation === FormOperation.VIEW) {
        this.bookForm.disable();
      }
    }

    // Track removal from the form control: the operator cleared the picker of a record
    // that HAS a stored cover. Merely opening the modal never arms a deletion.
    this.coverRemovalArmed = false;
    this.coverRemovalSubscription?.unsubscribe();
    this.coverRemovalSubscription = this.bookForm
      .get('bookCoverFile')!
      .valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        this.coverRemovalArmed = this.hasStoredCover && value === null;
      });

    this.isBookModalVisible = true;
    if (operation === FormOperation.ADD && isPlatformBrowser(this.platformId)) {
      setTimeout(() => document.getElementById('bookBarcodeScan')?.focus(), 0);
    }
  }

  /** Loads a reviewed queue item into the existing metadata lookup flow. */
  reviewBatchItem(isbn: string): void {
    if (this.isLookingUpMetadata || this.isSubmitting) return;
    this.barcodeValue = isbn;
    this.isReviewingBatchItem = true;
    this.lookupScannedIsbn();
    this.isReviewingBatchItem = false;
  }

  removeReviewBatchItem(isbn: string): void {
    const index = this.reviewBatchIsbns.indexOf(isbn);
    if (index >= 0) this.reviewBatchIsbns.splice(index, 1);
    this.scanStatus = `مورد از صف بازبینی حذف شد؛ ${this.reviewBatchIsbns.length} مورد باقی مانده است.`;
  }

  setContinuousScanMode(enabled: boolean): void {
    this.continuousScanMode = enabled;
    if (enabled) this.reviewBatchMode = false;
  }

  setReviewBatchMode(enabled: boolean): void {
    this.reviewBatchMode = enabled;
    if (enabled) this.continuousScanMode = false;
  }

  /** Handles only the focused scanner field, so normal keyboard input remains untouched. */
  lookupScannedIsbn(): void {
    const isbn = normalizeIsbn(this.barcodeValue);
    if (!isbn) { this.scanStatus = 'اسکن خالی است؛ شابک را وارد کنید.'; return; }
    if (!isValidIsbn(isbn)) { this.scanStatus = 'بارکد شابک معتبر نیست. رقم کنترلی را بررسی یا اطلاعات را دستی وارد کنید.'; return; }
    this.barcodeValue = '';
    if (this.reviewBatchMode && !this.isReviewingBatchItem) {
      if (this.reviewBatchIsbns.includes(isbn)) {
        this.scanStatus = 'این شابک از قبل در صف بازبینی است.';
      } else if (this.reviewBatchIsbns.length >= 50) {
        this.scanStatus = 'صف بازبینی به سقف ۵۰ مورد رسیده؛ ابتدا چند مورد را بررسی یا حذف کنید.';
      } else {
        this.reviewBatchIsbns.push(isbn);
        this.scanStatus = `شابک به صف بازبینی اضافه شد (${this.reviewBatchIsbns.length} مورد).`;
      }
      return;
    }
    if (this.continuousScanMode) {
      this.pendingBatchIsbns.push(isbn);
      this.processNextBatchScan();
      return;
    }
    if (this.completedScans.has(isbn)) {
      this.scanStatus = 'این شابک قبلاً بررسی شده است.';
      return;
    }
    if (this.isLookingUpMetadata) {
      this.scanStatus = 'جست‌وجوی قبلی هنوز تمام نشده؛ چند لحظه بعد دوباره اسکن کنید.';
      return;
    }
    this.isLookingUpMetadata = true;
    this.metadataSelectionOpen = false;
    this.scanStatus = 'در حال جست‌وجوی اطلاعات کتاب…';
    const requestId = ++this.metadataLookupRequestId;
    this.metadataLookupSubscription?.unsubscribe();
    this.metadataLookupSubscription = this.metadata.lookup(isbn)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
      next: (candidates) => {
        if (requestId !== this.metadataLookupRequestId) return;
        this.metadataLookupSubscription = undefined;
        this.completedScans.add(isbn);
        const reviewedIndex = this.reviewBatchIsbns.indexOf(isbn);
        if (reviewedIndex >= 0) this.reviewBatchIsbns.splice(reviewedIndex, 1);
        this.metadataCandidates = candidates;
        if (candidates.length === 1 && candidates[0]) this.applyMetadata(candidates[0]);
        else {
          if (this.continuousScanMode) {
            this.continuousScanMode = false;
            this.stopCameraScan();
          }
          this.scanStatus = candidates.length
            ? `${candidates.length} ویرایش پیدا شد؛ مورد درست را انتخاب کنید.`
            : 'اطلاعاتی پیدا نشد؛ می‌توانید فیلدها را دستی تکمیل کنید.';
        }
        this.isLookingUpMetadata = false;
      },
      error: (error: unknown) => {
        if (requestId !== this.metadataLookupRequestId) return;
        this.metadataLookupSubscription = undefined;
        if (this.continuousScanMode) {
          this.continuousScanMode = false;
          this.stopCameraScan();
        }
        if (error instanceof Error && 'status' in error && (error as { status?: number }).status === 404) {
          this.scanStatus = 'اطلاعاتی پیدا نشد؛ می‌توانید فیلدها را دستی تکمیل کنید.';
        } else {
          this.scanStatus = 'جست‌وجوی اطلاعات انجام نشد. شابک را نگه دارید و اطلاعات را دستی وارد کنید.';
        }
        this.isLookingUpMetadata = false;
      }
    });
  }

  async startPhoneScanner(): Promise<void> {
    if (this.phoneScannerSession || !isPlatformBrowser(this.platformId)) return;
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      this.scanStatus = 'برای اتصال گوشی، برنامه را با نشانی شبکهٔ رایانه و HTTPS باز کنید؛ localhost روی گوشی به خود گوشی اشاره می‌کند.';
      return;
    }
    this.isLookingUpMetadata = true;
    this.scanStatus = 'در حال ایجاد اتصال امن و موقت با گوشی…';
    const requestId = ++this.phoneSessionRequestId;
    this.phoneScannerCreateSubscription?.unsubscribe();
    this.phoneScannerCreateSubscription = this.phoneBarcodeRelay.createSession()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
      next: async session => {
        if (requestId !== this.phoneSessionRequestId || !this.isBookModalVisible) {
          this.phoneBarcodeRelay.closeSession(session.sessionId).subscribe({ error: () => undefined });
          return;
        }
        this.phoneScannerCreateSubscription = undefined;
        this.phoneScannerSession = session;
        this.lastPhoneScanSequence = 0;
        const phoneUrl = new URL('phone-scan', document.baseURI);
        phoneUrl.hash = `pair=${session.sessionId}.${session.pairingToken}`;
        this.phoneScannerUrl = phoneUrl.toString();
        this.scanStatus = 'اتصال ۱۰ دقیقه فعال است؛ QR را با PWA یا دوربین گوشی اسکن کنید.';
        try {
          const QRCode = await import('qrcode');
          const canvas = document.getElementById('phoneScannerQr') as HTMLCanvasElement | null;
          if (canvas) await QRCode.toCanvas(canvas, this.phoneScannerUrl, { width: 240, margin: 1, errorCorrectionLevel: 'M' });
        } catch {
          this.scanStatus = 'اتصال ساخته شد؛ لینک امن را با دکمهٔ بازکردن روی گوشی منتقل کنید.';
        }
        if (requestId !== this.phoneSessionRequestId || !this.isBookModalVisible) {
          this.phoneBarcodeRelay.closeSession(session.sessionId).subscribe({ error: () => undefined });
          this.phoneScannerSession = null;
          this.phoneScannerUrl = '';
          this.isLookingUpMetadata = false;
          return;
        }
        this.phoneScannerPoll = interval(800).pipe(
          switchMap(() => this.phoneBarcodeRelay.poll(session.sessionId, this.lastPhoneScanSequence).pipe(catchError(() => of([])))),
          takeUntilDestroyed(this.destroyRef),
        ).subscribe(scans => this.receivePhoneScans(scans));
        this.isLookingUpMetadata = false;
      },
      error: () => {
        if (requestId !== this.phoneSessionRequestId) return;
        this.phoneScannerCreateSubscription = undefined;
        this.isLookingUpMetadata = false;
        this.scanStatus = 'اتصال گوشی ایجاد نشد؛ شبکه و ورود کاربری را بررسی کنید.';
      },
    });
  }

  closePhoneScannerSession(): void {
    this.phoneSessionRequestId++;
    this.phoneScannerCreateSubscription?.unsubscribe();
    this.phoneScannerCreateSubscription = undefined;
    this.phoneScannerPoll?.unsubscribe();
    this.phoneScannerPoll = undefined;
    const sessionId = this.phoneScannerSession?.sessionId;
    this.phoneScannerSession = null;
    this.phoneScannerUrl = '';
    this.lastPhoneScanSequence = 0;
    if (sessionId) this.phoneBarcodeRelay.closeSession(sessionId).subscribe({ error: () => undefined });
  }

  private receivePhoneScans(scans: { sequence: number; barcode: string }[]): void {
    if (!scans.length) return;
    if (!this.continuousScanMode && (this.isLookingUpMetadata || this.metadataCandidates.length > 0
      || Boolean(this.bookForm.get('title')?.value))) return;
    for (const scan of scans) {
      if (!this.continuousScanMode && (this.isLookingUpMetadata || this.metadataCandidates.length > 0
        || Boolean(this.bookForm.get('title')?.value))) break;
      this.lastPhoneScanSequence = scan.sequence;
      this.barcodeValue = scan.barcode;
      this.lookupScannedIsbn();
      if (!this.continuousScanMode) break;
    }
  }

  /** Search global catalogs by Persian or Latin title/author before manual entry. */
  searchBookCatalog(): void {
    const query = this.catalogSearchQuery.trim();
    if (query.length < 2) {
      this.scanStatus = 'برای جست‌وجو، دست‌کم دو نویسه از عنوان یا نام نویسنده را بنویسید.';
      return;
    }
    if (this.isLookingUpMetadata) return;
    this.isLookingUpMetadata = true;
    this.metadataCandidates = [];
    this.metadataSelectionOpen = true;
    this.scanStatus = 'در حال جست‌وجوی فهرست‌های کتاب…';
    const requestId = ++this.metadataLookupRequestId;
    this.metadataLookupSubscription?.unsubscribe();
    this.metadataLookupSubscription = this.metadata.search(query).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (candidates) => {
        if (requestId !== this.metadataLookupRequestId) return;
        this.metadataLookupSubscription = undefined;
        this.metadataCandidates = candidates;
        this.scanStatus = candidates.length
          ? `${candidates.length} نتیجه از فهرست‌های کتاب پیدا شد؛ مورد درست را انتخاب کنید.`
          : 'نتیجه‌ای پیدا نشد؛ اطلاعات را دستی وارد کنید یا با شابک جست‌وجو کنید.';
        this.isLookingUpMetadata = false;
      },
      error: () => {
        if (requestId !== this.metadataLookupRequestId) return;
        this.metadataLookupSubscription = undefined;
        this.scanStatus = 'فهرست‌های برخط در دسترس نیستند؛ اطلاعات را دستی وارد کنید یا دوباره تلاش کنید.';
        this.isLookingUpMetadata = false;
      },
    });
  }

  private processNextBatchScan(): void {
    if (!this.continuousScanMode || this.isLookingUpMetadata || this.isSubmitting) return;
    const isbn = this.pendingBatchIsbns.shift();
    if (!isbn) return;
    this.isLookingUpMetadata = true;
    this.scanStatus = `در حال جست‌وجوی شابک ${isbn}…`;
    const requestId = ++this.metadataLookupRequestId;
    this.metadataLookupSubscription?.unsubscribe();
    this.metadataLookupSubscription = this.metadata.lookup(isbn).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (candidates) => {
        if (requestId !== this.metadataLookupRequestId) return;
        this.metadataLookupSubscription = undefined;
        this.isLookingUpMetadata = false;
        if (candidates.length === 1 && candidates[0]) {
          this.completedScans.add(isbn);
          this.applyMetadata(candidates[0]);
          if (!this.isSubmitting && this.continuousScanMode) {
            this.continuousScanMode = false;
            this.pendingBatchIsbns.length = 0;
            this.stopCameraScan();
          }
          return;
        }
        this.continuousScanMode = false;
        this.pendingBatchIsbns.length = 0;
        this.stopCameraScan();
        this.metadataCandidates = candidates;
        this.scanStatus = candidates.length
          ? `${candidates.length} ویرایش پیدا شد؛ مورد درست را انتخاب کنید. اسکن پیوسته متوقف شد.`
          : 'اطلاعاتی پیدا نشد؛ می‌توانید فیلدها را دستی تکمیل کنید. اسکن پیوسته متوقف شد.';
      },
      error: () => {
        if (requestId !== this.metadataLookupRequestId) return;
        this.metadataLookupSubscription = undefined;
        this.isLookingUpMetadata = false;
        this.continuousScanMode = false;
        this.pendingBatchIsbns.length = 0;
        this.stopCameraScan();
        this.scanStatus = 'جست‌وجوی اطلاعات انجام نشد؛ اسکن پیوسته متوقف شد. شابک و اطلاعات را دستی بررسی کنید.';
      },
    });
  }

  /** Starts an in-browser rear-camera scan; keyboard-wedge and manual entry stay available. */
  async startCameraScan(video: HTMLVideoElement): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || this.isStartingCamera || this.isCameraScanning) return;
    if (!this.selectedCameraId) this.selectedCameraId = this.rememberedCamera() ?? '';
    if (!window.isSecureContext) {
      this.scanStatus = 'دسترسی دوربین فقط در اتصال امن HTTPS یا روی localhost امکان‌پذیر است.';
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      this.scanStatus = 'این مرورگر به دوربین دسترسی نمی‌دهد. شابک را با اسکنر یا به‌صورت دستی وارد کنید.';
      return;
    }

    this.isStartingCamera = true;
    this.scanStatus = 'برای شروع اسکن، اجازهٔ دسترسی به دوربین را تأیید کنید.';
    try {
      const session = await this.cameraScanner.start(video, this.selectedCameraId, rawValue => {
          if (!this.isCameraScanning) return;
          if (!rawValue) {
            if (++this.emptyCameraFrames >= 8) this.lastCameraIsbn = null;
            return;
          }
          const cameraIsbn = normalizeIsbn(rawValue);
          if (!cameraIsbn) return;
          this.emptyCameraFrames = 0;
          if (cameraIsbn && cameraIsbn === this.lastCameraIsbn) return;
          this.lastCameraIsbn = cameraIsbn;
          this.barcodeValue = rawValue;
          this.flashCameraSuccess();
          if (!this.continuousScanMode) this.stopCameraScan();
          this.lookupScannedIsbn();
        });
      this.isCameraScanning = true;
      this.cameraDevices = session.devices;
      this.selectedCameraId = session.selectedDeviceId;
      this.rememberCamera(session.selectedDeviceId);
      this.torchSupported = session.torchSupported;
      this.torchEnabled = false;
      this.scanStatus = this.torchSupported
        ? 'دوربین فعال است؛ بارکد را در قاب نگه دارید. چراغ‌قوه در دسترس است.'
        : 'دوربین فعال است؛ بارکد را در قاب نگه دارید.';
    } catch (error) {
      this.cameraScanner.stop();
      this.isCameraScanning = false;
      this.scanStatus = this.cameraErrorMessage(error);
    } finally {
      this.isStartingCamera = false;
    }
  }

  /** Stops the video stream immediately when a code is read or the dialog is closed. */
  stopCameraScan(): void {
    this.cameraScanner.stop();
    this.isCameraScanning = false;
    this.torchEnabled = false;
    this.cameraPaused = false;
  }

  /** ردیف ۵۱ — فلش سبز کوتاه روی کادر پس از خواندن موفق بارکد. */
  private flashCameraSuccess(): void {
    this.cameraFlashSuccess = true;
    if (this.cameraFlashTimer !== null) clearTimeout(this.cameraFlashTimer);
    this.cameraFlashTimer = setTimeout(() => {
      this.cameraFlashSuccess = false;
      this.cameraFlashTimer = null;
    }, 450);
    this.playScanFeedback();
  }

  // ===== ردیف ۵۴ — کنترل‌های اسکنر =====
  cameraPaused = false;
  cameraZoomed = false;
  private lastScanFeedbackAt = 0;

  /** توقف/ادامهٔ decode؛ پیش‌نمایش زنده قطع نمی‌شود. */
  toggleCameraPause(): void {
    if (this.cameraPaused) {
      if (this.cameraScanner.resume()) {
        this.cameraPaused = false;
        this.scanStatus = 'اسکن ادامه یافت؛ بارکد را در قاب نگه دارید.';
      }
      return;
    }
    if (this.cameraScanner.pause()) {
      this.cameraPaused = true;
      this.scanStatus = 'اسکن متوقف شد؛ پیش‌نمایش زنده مانده است.';
    }
  }

  toggleCameraZoom(): void {
    this.cameraZoomed = !this.cameraZoomed;
  }

  /** به‌خاطر سپردن آخرین دوربین انتخابی برای دفعات بعد. */
  rememberCamera(deviceId: string): void {
    if (!deviceId) return;
    try { localStorage.setItem('library.camera.device', deviceId); } catch { /* storage may be blocked */ }
  }

  rememberedCamera(): string | null {
    try { return localStorage.getItem('library.camera.device'); } catch { return null; }
  }

  /** بوق و لرزش موفقیت با debounce تا بازخورد پشت سر هم تکرار نشود. */
  private playScanFeedback(): void {
    const now = Date.now();
    if (now - this.lastScanFeedbackAt < 1500) return;
    this.lastScanFeedbackAt = now;
    try { navigator.vibrate?.(120); } catch { /* unsupported */ }
    try {
      const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      const context = new AudioCtor();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = 880;
      gain.gain.value = 0.06;
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.12);
      setTimeout(() => { void context.close(); }, 300);
    } catch { /* audio unavailable */ }
  }

  async selectCamera(deviceId: string, video: HTMLVideoElement): Promise<void> {
    if (!deviceId || deviceId === this.selectedCameraId) return;
    this.selectedCameraId = deviceId;
    this.stopCameraScan();
    await this.startCameraScan(video);
  }

  async toggleCameraTorch(): Promise<void> {
    if (!this.torchSupported) {
      this.scanStatus = 'چراغ‌قوه توسط این دوربین یا مرورگر پشتیبانی نمی‌شود.';
      return;
    }
    try {
      this.torchEnabled = await this.cameraScanner.switchTorch(!this.torchEnabled);
      if (!this.torchEnabled) this.scanStatus = 'کنترل چراغ‌قوه در این دستگاه در دسترس نیست.';
    } catch {
      this.torchSupported = false;
      this.torchEnabled = false;
      this.scanStatus = 'کنترل چراغ‌قوه در این دستگاه در دسترس نیست.';
    }
  }

  private cameraErrorMessage(error: unknown): string {
    const name = typeof error === 'object' && error !== null && 'name' in error
      ? String((error as { name: unknown }).name)
      : '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return 'اجازهٔ دوربین داده نشد. دسترسی دوربین را در تنظیمات مرورگر فعال کنید یا اطلاعات را دستی وارد کنید.';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return 'دوربینی در این دستگاه پیدا نشد. می‌توانید از اسکنر یا ورود دستی استفاده کنید.';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return 'دوربین در برنامهٔ دیگری در حال استفاده است. آن را آزاد کنید و دوباره تلاش کنید.';
    }
    return 'شروع دوربین ممکن نشد. مجوزها و اتصال امن را بررسی کنید یا اطلاعات را دستی وارد کنید.';
  }

  completeEquivalentIsbn(source: 'isbn10' | 'isbn13'): void {
    if (this.currentFormOperation === FormOperation.VIEW) return;
    const target = source === 'isbn10' ? 'isbn13' : 'isbn10';
    const from = this.bookForm.get(source); const to = this.bookForm.get(target);
    if (!from || !to || to.value || typeof from.value !== 'string') return;
    const converted = source === 'isbn10' ? isbn10To13(from.value) : isbn13To10(from.value);
    if (converted) { to.setValue(converted); to.markAsDirty(); }
  }

  /** Row 142: Persian labels of fields last filled from online metadata (source shown in the form). */
  appliedMetadataFields: string[] = [];

  applyMetadata(metadata: BookMetadata): void {
    const isbn10 = metadata.isbn10 || (metadata.isbn13 ? isbn13To10(metadata.isbn13) : null);
    const sourceLabels: [boolean, string][] = [
      [!!metadata.title, 'عنوان'], [!!metadata.author, 'پدیدآور'], [!!metadata.publisher, 'ناشر'],
      [!!isbn10, 'شابک ۱۰'], [!!metadata.isbn13, 'شابک ۱۳'], [!!metadata.pageCount, 'تعداد صفحه'],
      [!!metadata.language, 'زبان'], [!!metadata.subject, 'موضوع'],
    ];
    this.appliedMetadataFields = sourceLabels.filter(([present]) => present).map(([, label]) => label);
    this.bookForm.patchValue({
      ...(metadata.title ? { title: metadata.title } : {}),
      ...(metadata.author ? { author: metadata.author } : {}),
      ...(metadata.publisher ? { publisher: metadata.publisher } : {}),
      ...(isbn10 ? { isbn10 } : {}),
      ...(metadata.isbn13 ? { isbn13: normalizeIsbn(metadata.isbn13) } : {}),
      ...(metadata.pageCount ? { pageCount: metadata.pageCount } : {}),
      ...(metadata.language ? { language: metadata.language } : {}),
      ...(metadata.subject ? { subject: metadata.subject } : {}),
    });
    this.bookForm.markAsDirty();
    this.metadataCandidates = [];
    this.metadataSelectionOpen = false;
    this.scanStatus = this.continuousScanMode
      ? 'اطلاعات پیدا شد؛ در حال ثبت کتاب…'
      : 'اطلاعات انتخاب‌شده در فرم قرار گرفت. پیش از ذخیره، فیلدها را بررسی و اصلاح کنید.';
    if (this.continuousScanMode) {
      if (this.bookForm.valid) this.onBookSubmit();
      else {
        this.continuousScanMode = false;
        this.stopCameraScan();
        this.scanStatus = 'اطلاعات بارکد کامل نیست؛ حالت فهرست‌نویسی سریع متوقف شد تا فیلدهای لازم را بررسی کنید.';
      }
    }
  }

  /**
   * URL shown as the stored-cover preview in the modal: the fetched object URL, or a
   * legacy inline URL/base64 value. Hidden while a removal is pending.
   */
  get coverPreviewUrl(): string | null {
    if (this.coverRemovalArmed || this.bookForm?.get('bookCoverFile')?.value instanceof File) {
      return null;
    }    const id = this.currentEditingBookId;
    const fromLoader = id !== null && this.hasStoredCover
      ? this.imageLoader.getCached('cover', id)
      : null;
    return fromLoader ?? this.currentCoverUrl;
  }

  /**
   * True when the operator cleared the cover of a book that already had one — the only
   * moment a removal may be signalled.
   */
  get shouldRemoveCover(): boolean {
    return this.coverRemovalArmed;
  }


  /**
   * Rebuilds the editable `File` for a stored cover, or null when there is none to rebuild.
   *
   * A `File` is returned as-is; a `data:` URL / bare base64 blob is decoded; a plain URL
   * yields **null**, because it cannot become a `File`. Null here means "nothing to
   * pre-fill" — never "the operator cleared it" (that reading silently deleted covers).
   */
  private coverToFile(cover: BookModel['bookCoverFile']): File | null {
    return storedImageToFile(cover, 'book-cover.jpg');
  }

  /** Row 120: leaving the page with unsaved modal edits prompts via the route guard. */
  hasUnsavedChanges(): boolean {
    return this.isBookModalVisible && this.bookForm.dirty;
  }

  onBookModalClose(): void {
    this.metadataLookupRequestId++;
    this.metadataLookupSubscription?.unsubscribe();
    this.metadataLookupSubscription = undefined;
    this.isLookingUpMetadata = false;
    this.workSearchSubscription?.unsubscribe();
    this.workSearchSubscription = undefined;
    this.workLoading = false;
    this.continuousScanMode = false;
    this.closePhoneScannerSession();
    this.pendingBatchIsbns.length = 0;
    this.reviewBatchIsbns.length = 0;
    this.stopCameraScan();
    this.isBookModalVisible = false;
  }

  onBookSubmit(): void {
    if (this.bookForm.invalid) {
      this.bookForm.markAllAsTouched();
      if (isPlatformBrowser(this.platformId)) {
        // Row 120: land on the first problem instead of only toasting about it.
        focusFirstInvalid(document.querySelector('app-modal') ?? document);
        this.toast.show('لطفاً تمامی فیلدهای ضروری را به درستی پر کنید.', { duration: 3000 });
      }
      return;
    }

    this.isSubmitting = true;

    // Strip the file control from the JSON DTO: `book` must stay a plain BookModel, and
    // the binary travels in the multipart part.
    const rawFormValue = this.bookForm.getRawValue() as BookModel & { bookCoverFile: File | null };
    const { bookCoverFile, workId, ...bookFields } = rawFormValue;
    const bookDataFromForm: BookModel = {
      ...bookFields,
      // `''` is not a valid LocalDate; the API expects null/absent for "no date".
      publicationDate: bookFields.publicationDate || null,
    };

    let serviceCall: Observable<BookModel>;
    let successMessage: string;

    let fileToSend: File | null | undefined = undefined;
    if (this.shouldRemoveCover) {
      fileToSend = null;
    } else if (bookCoverFile instanceof File) {
      fileToSend = bookCoverFile;
    }

    if (this.currentFormOperation === FormOperation.UPDATE && this.currentEditingBookId) {
      serviceCall = this.bookService.updateBook(this.currentEditingBookId, bookDataFromForm, fileToSend, (workId ?? null) !== this.originalWorkId || this.originalWorkId === null ? (workId ?? null) : undefined);
      successMessage = 'کتاب با موفقیت بروزرسانی شد!';
    } else {
      serviceCall = this.bookService.addBook(bookDataFromForm, fileToSend ?? undefined, workId);
      successMessage = 'کتاب با موفقیت اضافه شد!';
    }

    serviceCall.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (isPlatformBrowser(this.platformId)) {
          this.toast.show(successMessage, { duration: 3000 });
        }
        // The stored bytes changed (or were deleted): drop the cached object URL so the
        // list re-reads them instead of showing a stale image.
        if (this.currentFormOperation === FormOperation.ADD) this.formDrafts.clear('book-add');
        this.imageLoader.forget('cover', this.currentEditingBookId);
        this.isSubmitting = false;
        if (this.currentFormOperation === FormOperation.ADD && this.continuousScanMode) {
          this.bookForm.reset({ active: true, bookCoverFile: null });
          this.fileError = null;
          this.coverRemovalArmed = false;
          this.completedScans.clear();
          this.metadataCandidates = [];
          this.scanStatus = 'کتاب ثبت شد؛ بارکد بعدی را اسکن کنید.';
          this.barcodeValue = '';
          setTimeout(() => document.getElementById('bookBarcodeScan')?.focus(), 0);
          this.processNextBatchScan();
        } else {
          this.closePhoneScannerSession();
          this.isBookModalVisible = false;
        }
        this.loadBooks();
      },
      error: (error) => {
        console.error('Error submitting book:', error);
        const hasFieldErrors = applyApiFieldErrors(this.bookForm, error);
        if (hasFieldErrors && isPlatformBrowser(this.platformId)) {
          const visibleForm = document.getElementById('bookFormInternal');
          focusFirstInvalid(visibleForm ?? document.querySelector('app-modal') ?? document);
        }
        const backendError = apiErrorMessage(error, 'ثبت اطلاعات کتاب انجام نشد.');
        if (isPlatformBrowser(this.platformId)) {
          this.toast.show(`خطا: ${backendError} لطفاً دوباره تلاش کنید.`, { duration: 5000 });
        }
        this.isSubmitting = false;
        if (this.continuousScanMode) {
          this.continuousScanMode = false;
          this.pendingBatchIsbns.length = 0;
          this.stopCameraScan();
          this.scanStatus = 'ثبت کتاب انجام نشد؛ اسکن پیوسته متوقف شد تا اطلاعات را بررسی کنید.';
        }
      }
    });
  }

  /**
   * Receives the picker's validation message. The picker rejects bad type/size itself and
   * keeps any previously valid file, so the component only mirrors the message.
   */
  onCoverValidationError(message: string | null): void {
    this.fileError = message;
  }

  /**
   * Mirrors picker state changes. The picker owns the preview of a newly selected file;
   * this only clears any stale validation message.
   */
  onCoverFileChange(): void {
    this.fileError = null;
  }

  async deleteBook(book: BookModel): Promise<void> {
    if (!book.id) {
      if (isPlatformBrowser(this.platformId)) {
        this.toast.show('امکان حذف کتاب بدون شناسه وجود ندارد.', { duration: 3000 });
      }
      return;
    }
    const confirmed = await this.confirmation.confirm({
      title: 'حذف کتاب',
      message: `آیا از حذف کتاب "${book.title}" با شناسه ${book.id} مطمئن هستید؟`,
      confirmLabel: 'حذف',
    });
    if (confirmed) {
      this.performDelete(book);
    }
  }

  private performDelete(book: BookModel): void {
    if (!book.id) return;
    this.bookService.deleteBook(book.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (isPlatformBrowser(this.platformId)) {
          this.toast.show(`کتاب "${book.title}" با موفقیت حذف شد.`, { duration: 3000 });
        }
        // Deactivated server-side (soft delete): release its cached cover too.
        this.imageLoader.forget('cover', book.id);
        if (this.data.length === 1 && this.currentPage > 0) {
          this.currentPage--;
        }
        this.loadBooks();
      },
      error: (err) => {
        console.error('Error deleting book:', err);
        if (isPlatformBrowser(this.platformId)) {
          this.toast.show('خطا در حذف کتاب. لطفاً دوباره تلاش کنید.', { duration: 5000 });
        }
      }
    });
  }

  get FormOperationEnum() {
    return FormOperation;
  }

  readonly excelImportForm = this.fb.group({
    excelFile: [null as File | null],
  });

  get excelPreviewExpired(): boolean {
    const expiresAt = this.importPreview?.expiresAt;
    if (!expiresAt) return false;
    const timestamp = new Date(expiresAt).getTime();
    return Number.isFinite(timestamp) && timestamp <= Date.now();
  }

  get hasExcelImportFile(): boolean {
    return this.excelImportForm.controls.excelFile.value instanceof File;
  }

  openExcelImportModal(): void {
    this.importRequestVersion++;
    this.isExcelImportModalVisible = true;
    this.excelImportForm.reset({ excelFile: null });
    this.importError = null;
    this.isImporting = false;
    this.importPreview = null;
    this.previewedImportFile = null;
  }

  onExcelImportModalClose(): void {
    this.importRequestVersion++;
    this.isExcelImportModalVisible = false;
    this.importPreview = null;
    this.previewedImportFile = null;
    this.isImporting = false;
  }

  onExcelFileChange(): void {
    this.importRequestVersion++;
    this.isImporting = false;
    this.importPreview = null;
    this.previewedImportFile = null;
    this.importError = null;
  }

  /** Excel picker validation message (wrong extension or too large). */
  onExcelValidationError(message: string | null): void {
    this.importError = message;
  }

  onExcelImportSubmit(): void {
    const excelFile = this.excelImportForm.get('excelFile')?.value as File | null;
    if (this.isImporting) return;
    if (!excelFile) {
      this.importError = 'لطفاً ابتدا یک فایل را انتخاب کنید.';
      return;
    }

    const confirming = this.importPreview !== null && this.previewedImportFile === excelFile;
    if (confirming && this.excelPreviewExpired) {
      this.importError = 'مهلت پیش‌نمایش تمام شده است؛ فایل را دوباره پیش‌نمایش کنید.';
      this.importPreview = null;
      this.previewedImportFile = null;
      return;
    }
    const requestVersion = ++this.importRequestVersion;
    this.isImporting = true;
    this.importError = null;

    if (!confirming) {
      this.importPreview = null;
      this.previewedImportFile = null;
      this.bookService.previewBooksFromExcel(excelFile)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: preview => {
            if (requestVersion !== this.importRequestVersion || !this.isExcelImportModalVisible
                || this.excelImportForm.get('excelFile')?.value !== excelFile) return;
            this.isImporting = false;
            this.importPreview = preview;
            this.previewedImportFile = excelFile;
          },
          error: err => {
            if (requestVersion === this.importRequestVersion) this.handleExcelImportError(err);
          },
        });
      return;
    }

    const previewToken = this.importPreview?.previewToken;
    if (!previewToken) {
      this.isImporting = false;
      this.importError = 'پیش‌نمایش معتبر نیست؛ دوباره فایل را پیش‌نمایش کنید.';
      this.importPreview = null;
      this.previewedImportFile = null;
      return;
    }

    this.bookService.importBooksFromExcel(previewToken)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          if (requestVersion !== this.importRequestVersion || !this.isExcelImportModalVisible) return;
          this.isImporting = false;
          this.isExcelImportModalVisible = false;
          this.excelImportForm.reset({ excelFile: null });
          this.importPreview = null;
          this.previewedImportFile = null;
          const skipped = result.skippedDuplicates ?? 0;
          const duplicateRows = result.duplicateRows?.length
            ? ` ردیف‌های تکراری: ${result.duplicateRows.join('، ')}.`
            : '';
          const message = skipped
            ? `${result.imported ?? 0} کتاب وارد شد و ${skipped} ردیف تکراری نادیده گرفته شد.${duplicateRows}`
            : `${result.imported ?? 0} کتاب از فایل اکسل با موفقیت وارد شد.`;
          if (isPlatformBrowser(this.platformId)) {
            this.toast.show(message, { duration: 9000 });
          }
          this.loadBooks();
        },
        error: err => {
          if (requestVersion === this.importRequestVersion) this.handleExcelImportError(err);
        },
      });
  }

  private handleExcelImportError(err: unknown): void {
    this.isImporting = false;
    console.error('Excel import operation failed:', err);
    const response = err && typeof err === 'object' ? err as { error?: unknown; message?: string } : {};
    const apiMessage = response.error && typeof response.error === 'object'
      ? (response.error as { message?: string }).message
      : typeof response.error === 'string' ? response.error : undefined;
    const errorMessage = apiMessage || response.message
      || 'خطا در پردازش فایل. لطفاً فایل را بررسی کرده و دوباره تلاش کنید.';
    this.importError = errorMessage;
    if (isPlatformBrowser(this.platformId)) {
      this.toast.show(`خطا: ${errorMessage}`, { duration: 7000 });
    }
  }

  downloadExcelTemplate(): void {
    downloadUrl('./assets/excel/book-import-template.xlsx', 'book-import-template.xlsx', this.platformId);
  }

}
