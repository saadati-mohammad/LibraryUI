import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { SelectComponent } from '../../ui/select/select.component';
import { isPlatformBrowser } from '@angular/common';
import { Component, DestroyRef, HostListener, inject, OnInit, PLATFORM_ID, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { LoanFormFactory } from './loan-form.factory';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { ToastService } from '../../core/service/toast.service';
import { MatTooltipModule } from '@angular/material/tooltip';
import { catchError, finalize, firstValueFrom, of, debounceTime, forkJoin, Observable, Subject, Subscription, switchMap } from 'rxjs';
import { BookLoanFilterModel, BookLoanModel, CreateLoanRequest, LoanStatus, loanRejectionReason, loanStatusLabel } from '../../core/model/bookLoanModel';
import { ReservationService } from '../../core/service/reservation.service';
import { BookModel } from '../../core/model/bookModel';
import { BookItem } from '../../core/model/book-item.model';
import { BookItemService } from '../../core/service/book-item.service';
import { PersonModel } from '../../core/model/personModel';
import { BookLoanService } from '../../core/service/book-loan.service';
import { BookService } from '../../core/service/book.service';
import { PersonService } from '../../core/service/person.service';
import { InputDeviceService } from '../../core/service/input-device.service';
import { apiErrorMessage, applyApiFieldErrors } from '../../core/util/api-error.util';
import { focusFirstInvalid } from '../../core/util/form-focus.util';
import { isValidIsbn, normalizeIsbn } from '../../core/util/isbn.util';
import { isValidNationalCode } from '../../core/util/persian-text.util';
import { ListComponent, TableColumn } from '../../shared/component/list/list.component';
import { PrintReceiptComponent, ReceiptField } from '../../shared/component/print-receipt/print-receipt.component';
import { ModalComponent } from '../../shared/component/modal/modal.component';
import { ConfirmationService } from '../../shared/service/confirmation.service';
import { PagedFilterPage } from '../../shared/component/paged-filter-page';
import type { InputDeviceRuntimeProfile, InputFormPolicy } from '../../core/model/input-device.model';
import type { UnsavedChangesAware } from '../../core/guard/unsaved-changes.guard';
import { isKeyboardWedgeAllowed, keyboardWedgeProfileFor } from '../../core/util/input-device-policy.util';

type LoanFilterKey = 'personNationalId' | 'bookIsbn' | 'status' | 'dueDateFrom' | 'dueDateTo';
interface LoanFilterChip { key: LoanFilterKey; label: string; value: string; }

interface QueuedLoanRequest {
  request: CreateLoanRequest;
  idempotencyKey: string;
  /** Old queue rows have no recoverable key; never replay them automatically. */
  needsReconciliation?: boolean;
}
import { DateInputComponent } from '../../shared/component/date-input/date-input.component';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { ScannerInputComponent } from '../../shared/component/scanner-input/scanner-input.component';
import { FaIconComponent } from '../../ui/icon/icon.component';

/** Bounded autocomplete page size — never fetch a thousand rows to fill a picker. */
const SEARCH_PAGE_SIZE = 25;

/** Debounce for the type-ahead searches (ms). */
const SEARCH_DEBOUNCE_MS = 300;


@Component({
  selector: 'app-loan',
  standalone: true,
  imports: [SelectComponent, FaIconComponent, RouterLink, 
    ReactiveFormsModule,
    FormsModule,
    MatAutocompleteModule,
    MatFormFieldModule,
    MatSelectModule,
    MatInputModule,
    MatButtonModule,
    MatTooltipModule,
    MatMenuModule,
    MatProgressSpinnerModule,
    MatExpansionModule,
    MatCheckboxModule,
    MatCardModule,
    
    ListComponent,
    ModalComponent,
    DateInputComponent,
    InlineAlertComponent,
    PrintReceiptComponent,
    ScannerInputComponent,
],
  templateUrl: './loan.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./loan.component.css'],
})
export class LoanComponent extends PagedFilterPage<BookLoanModel> implements OnInit, UnsavedChangesAware {
  get unsavedChangesMessage(): string {
    if (this.quickItems.length) {
      return `${this.quickItems.length} کتاب هنوز در میز امانت سریع ثبت نشده است؛ با ترک صفحه این فهرست پاک می‌شود. صفحه را ترک می‌کنید؟`;
    }
    if (this.isLoanModalVisible) {
      return 'اطلاعات فرم ثبت امانت ذخیره نشده است؛ با ترک صفحه از بین می‌رود. صفحه را ترک می‌کنید؟';
    }
    return 'تغییرات عملیات تکمیلی امانت ذخیره نشده است؛ با ترک صفحه از بین می‌رود. صفحه را ترک می‌کنید؟';
  }

  hasUnsavedChanges(): boolean {
    // Quick-desk drafts remain in memory even if the operator closes the panel.
    const quickDeskHasDrafts = this.quickItems.length > 0;
    const loanFormHasDraft = this.isLoanModalVisible && (
      this.loanForm.dirty
      || this.loanForm.get('personId')?.value != null
      || this.loanForm.get('bookId')?.value != null
      || this.loanForm.get('bookItemId')?.value != null
      || Boolean(String(this.loanForm.get('notes')?.value ?? '').trim())
    );
    const opsFormHasDraft = this.isOpsVisible && (
      this.opsStatus !== ''
      || this.opsReason.trim().length > 0
      || (this.canEditDueDate && !!this.opsLoan && this.opsDueDate !== this.opsLoan.dueDate)
    );
    return quickDeskHasDrafts || loanFormHasDraft || opsFormHasDraft;
  }

  tableTitle = 'لیست امانت‌ها';
  receiptFields: ReceiptField[] | null = null;
  showReceipt(loan: BookLoanModel): void { this.receiptFields = [{ label: 'شناسه امانت', value: String(loan.id) }, { label: 'کتاب', value: loan.bookTitle || 'نامشخص' }, { label: 'عضو', value: `${loan.personFirstName || ''} ${loan.personLastName || ''}`.trim() || 'نامشخص' }, { label: 'بارکد نسخه', value: loan.bookItemBarcode || 'ثبت نشده' }, { label: 'تاریخ امانت', value: loan.loanDate || 'نامشخص' }, { label: 'سررسید', value: loan.dueDate || 'نامشخص' }, { label: 'تاریخ بازگشت', value: loan.returnDate || 'ثبت نشده' }, { label: 'تعداد تمدید', value: loan.renewalCount != null ? String(loan.renewalCount) : '—' }, { label: 'آخرین تمدید', value: loan.lastRenewedAt || '—' }, { label: 'وضعیت', value: loan.status }]; }
  columns: TableColumn[] = [];

  // Modal & Form state
  isLoanModalVisible = false;
  loanForm: FormGroup;
  isSubmitting = false;
  scanValue = '';

  // --- Row 65/140: quick desk (میز امانت سریع) ---------------------------------
  quickDeskVisible = false;
  quickMemberScan = '';
  quickMember: PersonModel | null = null;
  quickMemberActiveLoans: number | null = null;
  quickBookScan = '';
  quickItems: { bookId: number; title: string }[] = [];
  private quickMemberLookupRequestId = 0;
  private quickBookLookupRequestId = 0;
  quickNotice = '';
  quickBusy = false;
  quickReturnValue = '';
  private quickMemberInputPolicy: InputFormPolicy | null = null;
  private quickCheckoutInputPolicy: InputFormPolicy | null = null;
  private quickPolicyRequestId = 0;
  quickPolicyReady = false;

  get quickMemberWedgeProfile(): InputDeviceRuntimeProfile | null {
    return keyboardWedgeProfileFor(this.quickMemberInputPolicy);
  }
  get quickBookWedgeProfile(): InputDeviceRuntimeProfile | null {
    return keyboardWedgeProfileFor(this.quickCheckoutInputPolicy);
  }
  get quickMemberScannerAllowed(): boolean {
    return this.quickPolicyReady && isKeyboardWedgeAllowed(this.quickMemberInputPolicy);
  }
  get quickBookScannerAllowed(): boolean {
    return this.quickPolicyReady && isKeyboardWedgeAllowed(this.quickCheckoutInputPolicy);
  }

  // --- Row 91: offline queue for quick-desk loans ------------------------------
  private static readonly QUICK_QUEUE_KEY = 'loan-quick-desk-queue-v2';
  private static readonly LEGACY_QUICK_QUEUE_KEY = 'loan-quick-desk-queue-v1';
  quickQueue: QueuedLoanRequest[] = [];
  private quickFlushing = false;
  get quickQueueNeedsReconciliationCount(): number {
    return this.quickQueue.filter(item => item.needsReconciliation || !item.idempotencyKey).length;
  }

  // --- Row 68: supplementary loan operations -----------------------------------
  isOpsVisible = false;
  opsLoan: BookLoanModel | null = null;
  opsDueDate = '';
  opsStatus: LoanStatus | '' = '';
  opsReason = '';
  opsError = '';
  opsBusy = false;

  readonly operationalStatusOptions: { value: LoanStatus; label: string }[] = [
    { value: 'RETURNED', label: 'بازگشت واقعی / تأیید بازگشت' },
    { value: 'LOST', label: 'گم‌شده؛ هنوز تحویل نشده' },
    { value: 'DAMAGED', label: 'تحویل‌شده با آسیب؛ نیازمند تعمیر' },
    { value: 'CLAIMED_RETURNED', label: 'ادعای بازگشت؛ نیازمند بررسی' },
  ];

  get availableOperationalStatusOptions(): { value: LoanStatus; label: string }[] {
    const status = this.opsLoan?.status;
    if (status === 'ON_LOAN' || status === 'OVERDUE') return this.operationalStatusOptions;
    if (status === 'LOST' || status === 'CLAIMED_RETURNED') {
      return this.operationalStatusOptions.filter(option => option.value === 'RETURNED');
    }
    return [];
  }

  get canEditDueDate(): boolean {
    return this.opsLoan?.status === 'ON_LOAN' || this.opsLoan?.status === 'OVERDUE';
  }

  private audioCtx: AudioContext | null = null;

  /** Row 140: audible + haptic feedback for scan outcomes (best-effort). */
  private scanFeedback(ok: boolean): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      navigator.vibrate?.(ok ? 40 : 180);
    } catch {
      // vibration is best-effort
    }
    try {
      this.audioCtx ??= new AudioContext();
      const ctx = this.audioCtx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = ok ? 880 : 220;
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    } catch {
      // audio feedback is best-effort
    }
  }

  /** Row 140: F2 loan modal, F3 return scan, `/` quick desk, Esc closes the desk. */
  @HostListener('document:keydown', ['$event'])
  onDeskShortcut(event: KeyboardEvent): void {
    if (event.key === 'F2') {
      event.preventDefault();
      this.openLoanModal();
      return;
    }
    if (event.key === 'F3') {
      event.preventDefault();
      document.getElementById('loanReturnBarcode')?.focus();
      return;
    }
    if (event.key === 'Escape' && this.quickDeskVisible) {
      this.closeQuickDesk();
      return;
    }
    if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return;
      event.preventDefault();
      this.openQuickDesk();
    }
  }

  openQuickDesk(): void {
    this.quickDeskVisible = true;
    this.toggleQuickFullscreen(true);
    this.loadQuickDeskPolicies();
    setTimeout(() => document.getElementById('quickMemberScan')?.focus(), 50);
  }

  private loadQuickDeskPolicies(): void {
    const requestId = ++this.quickPolicyRequestId;
    this.quickPolicyReady = false;
    this.quickMemberInputPolicy = null;
    this.quickCheckoutInputPolicy = null;

    forkJoin({
      member: this.inputDevices.effectivePolicy('member-lookup').pipe(catchError(() => of(null))),
      checkout: this.inputDevices.effectivePolicy('loan-checkout').pipe(catchError(() => of(null))),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(result => {
      if (requestId !== this.quickPolicyRequestId || !this.quickDeskVisible) return;
      this.quickMemberInputPolicy = result.member;
      this.quickCheckoutInputPolicy = result.checkout;
      this.quickPolicyReady = true;
    });
  }

  closeQuickDesk(): void {
    this.quickPolicyRequestId++;
    this.quickMemberLookupRequestId++;
    this.quickBookLookupRequestId++;
    this.quickDeskVisible = false;
    this.quickMemberInputPolicy = null;
    this.quickCheckoutInputPolicy = null;
    this.quickPolicyReady = false;
    this.toggleQuickFullscreen(false);
  }

  toggleQuickFullscreen(enter: boolean): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      if (enter) {
        void document.getElementById('quickDeskPanel')?.requestFullscreen?.().catch(() => undefined);
      } else if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => undefined);
      }
    } catch {
      // fullscreen is best-effort; the panel still works inline
    }
  }

  /** Row 65: scan the member card (national id) and show the member banner. */
  quickScanMember(): void {
    const scanned = this.quickMemberScan.trim();
    this.quickMemberScan = '';
    const requestId = ++this.quickMemberLookupRequestId;
    this.quickBookLookupRequestId++;
    const nationalId = scanned
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

    if (!isValidNationalCode(nationalId)) {
      this.quickNotice = 'کد ملی عضو معتبر نیست؛ ده رقم و رقم کنترل آن را بررسی کنید.';
      this.scanFeedback(false);
      return;
    }

    // Never let a queued book list silently move from one member to another.
    const currentNationalId = this.quickMember?.nationalId ?? null;
    if (this.quickItems.length && currentNationalId && currentNationalId !== nationalId) {
      this.quickNotice = 'کتاب‌هایی در صف برای عضو فعلی وجود دارد؛ ابتدا آن‌ها را ثبت کنید یا از صف حذف کنید، سپس عضو دیگری انتخاب کنید.';
      this.scanFeedback(false);
      return;
    }

    this.quickMember = null;
    this.quickMemberActiveLoans = null;
    this.personService.getPersonList({ active: true, nationalId }, 0, SEARCH_PAGE_SIZE)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          if (requestId !== this.quickMemberLookupRequestId) return;
          const matches = result.content.filter((p) => p.nationalId === nationalId);
          if (matches.length !== 1 || typeof matches[0]?.id !== 'number') {
            this.quickNotice = 'عضویی با این کد ملی پیدا نشد.';
            this.scanFeedback(false);
            return;
          }

          this.quickMember = matches[0];
          this.scanFeedback(true);
          const memberId = matches[0].id;
          this.loanService.getLoanList({ personNationalId: nationalId, status: 'ON_LOAN' }, 0, 1)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: (page) => {
                if (requestId === this.quickMemberLookupRequestId && this.quickMember?.id === memberId) {
                  this.quickMemberActiveLoans = page.totalElements;
                }
              },
              error: () => {
                if (requestId === this.quickMemberLookupRequestId && this.quickMember?.id === memberId) {
                  this.quickMemberActiveLoans = null;
                }
              },
            });
          this.quickNotice = `عضو «${matches[0].firstName ?? ''} ${matches[0].lastName ?? ''}» انتخاب شد؛ نسخه‌ها را اسکن کنید.`;
          setTimeout(() => {
            if (requestId === this.quickMemberLookupRequestId && this.quickMember?.id === memberId) {
              document.getElementById('quickBookScan')?.focus();
            }
          }, 50);
        },
        error: () => {
          if (requestId !== this.quickMemberLookupRequestId) return;
          this.quickNotice = 'جست‌وجوی عضو انجام نشد؛ اتصال شبکه را بررسی کنید.';
          this.scanFeedback(false);
        },
      });
  }

  /** Row 65: successive copy scans queue books for the selected member. */
  quickScanBook(): void {
    const raw = this.quickBookScan.trim();
    this.quickBookScan = '';
    // Keep parallel book lookups from the same selected member; the generation
    // changes only when the member changes or the quick desk closes.
    const requestId = this.quickBookLookupRequestId;
    const memberId = this.quickMember?.id ?? null;
    if (!this.quickMember || typeof memberId !== 'number') {
      this.quickNotice = 'ابتدا کارت عضو را اسکن کنید.';
      this.scanFeedback(false);
      return;
    }
    const isbn = normalizeIsbn(raw);
    if (!isValidIsbn(isbn)) {
      this.quickNotice = 'شابک معتبر نیست؛ دوباره اسکن کنید.';
      this.scanFeedback(false);
      return;
    }
    this.bookService.getBookList({ active: true, ...(isbn.length === 10 ? { isbn10: isbn } : { isbn13: isbn }) }, 0, SEARCH_PAGE_SIZE)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          if (requestId !== this.quickBookLookupRequestId || this.quickMember?.id !== memberId) return;
          const matches = result.content.filter((b) => normalizeIsbn((isbn.length === 10 ? b.isbn10 : b.isbn13) ?? '') === isbn);
          if (matches.length !== 1 || result.totalElements > 1 || typeof matches[0]?.id !== 'number') {
            this.quickNotice = matches.length || result.totalElements > 1
              ? 'چند کتاب با این شابک پیدا شد؛ این کتاب را از مودال ثبت امانت انتخاب کنید.'
              : 'کتابی با این شابک پیدا نشد.';
            this.scanFeedback(false);
            return;
          }
          if (this.quickItems.some((item) => item.bookId === matches[0].id)) {
            this.quickNotice = `«${matches[0].title ?? ''}» در صف هست؛ اسکن تکراری نادیده گرفته شد.`;
            this.scanFeedback(false);
            return;
          }
          this.quickItems = [...this.quickItems, { bookId: matches[0].id, title: matches[0].title ?? '' }];
          this.quickNotice = `«${matches[0].title ?? ''}» به صف اضافه شد.`;
          this.scanFeedback(true);
        },
        error: () => {
          if (requestId !== this.quickBookLookupRequestId || this.quickMember?.id !== memberId) return;
          this.quickNotice = 'جست‌وجوی کتاب انجام نشد؛ اتصال شبکه را بررسی کنید.';
          this.scanFeedback(false);
        },
      });
  }

  removeQuickItem(index: number): void {
    this.quickItems = this.quickItems.filter((_, i) => i !== index);
  }

  /** Row 140: undo the last quick-desk scan. */
  undoLastQuickScan(): void {
    if (!this.quickItems.length) return;
    const removed = this.quickItems[this.quickItems.length - 1];
    this.quickItems = this.quickItems.slice(0, -1);
    this.quickNotice = `آخرین اسکن («${removed.title}») از صف حذف شد.`;
  }

  /** Persist each quick-desk request and key before sending it to the server. */
  async submitQuickLoans(): Promise<void> {
    const member = this.quickMember;
    if (!member || this.quickBusy || !this.quickItems.length || !Number.isSafeInteger(member.id)) return;

    let queued: QueuedLoanRequest[];
    try {
      if (typeof crypto === 'undefined' || typeof crypto.randomUUID !== 'function') {
        throw new Error('Secure UUID generation is not available');
      }
      queued = this.quickItems.map(item => ({
        request: { personId: member.id as number, bookId: item.bookId },
        idempotencyKey: crypto.randomUUID(),
      }));
    } catch {
      this.quickNotice = 'مرورگر امکان ساخت کلید امن برای ثبت بدون تکرار را فراهم نکرد؛ این عملیات ارسال نشد.';
      this.scanFeedback(false);
      return;
    }

    const previousQueue = this.quickQueue;
    this.quickQueue = [...previousQueue, ...queued];
    if (!this.persistQuickQueue()) {
      this.quickQueue = previousQueue;
      this.quickNotice = 'صف در مرورگر ذخیره نشد؛ برای جلوگیری از ثبت تکراری هیچ درخواستی ارسال نشد.';
      this.scanFeedback(false);
      return;
    }
    this.quickItems = [];

    if (isPlatformBrowser(this.platformId) && !navigator.onLine) {
      this.quickNotice = 'اتصال برقرار نیست؛ امانت‌ها همراه با کلیدهای یکتا در صف ذخیره شدند.';
      this.scanFeedback(false);
      return;
    }

    this.quickBusy = true;
    await this.flushQuickQueue();
    this.quickBusy = false;
    this.quickNotice = this.quickQueue.length
      ? 'بعضی درخواست‌ها هنوز تعیین تکلیف نشده‌اند؛ کلید آن‌ها حفظ شده و در تلاش بعدی دوباره استفاده می‌شود.'
      : 'همهٔ امانت‌های صف ثبت شدند.';
    this.scanFeedback(this.quickQueue.length === 0);
  }

  retryQuickQueue(): void {
    if (this.quickBusy || this.quickFlushing || this.quickQueueNeedsReconciliationCount > 0) return;
    this.quickBusy = true;
    void this.flushQuickQueue().finally(() => { this.quickBusy = false; });
  }

  /** Row 65: quick return from the desk reuses the guarded return flow. */
  quickScanReturn(): void {
    this.returnScanValue = this.quickReturnValue;
    this.processReturnScan();
    this.quickReturnValue = '';
  }

  private persistQuickQueue(): boolean {
    if (!isPlatformBrowser(this.platformId)) return false;
    try {
      localStorage.setItem(LoanComponent.QUICK_QUEUE_KEY, JSON.stringify(this.quickQueue));
      return true;
    } catch {
      this.quickNotice = 'ذخیرهٔ صف در مرورگر ممکن نشد؛ درخواست ارسال نشد.';
      return false;
    }
  }

  private isCreateLoanRequest(value: unknown): value is CreateLoanRequest {
    if (!value || typeof value !== 'object') return false;
    const candidate = value as Partial<CreateLoanRequest>;
    return Number.isSafeInteger(candidate.personId) && (candidate.personId ?? 0) > 0
      && Number.isSafeInteger(candidate.bookId) && (candidate.bookId ?? 0) > 0;
  }

  private restoreQuickQueue(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const raw = localStorage.getItem(LoanComponent.QUICK_QUEUE_KEY);
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      if (Array.isArray(parsed)) {
        this.quickQueue = parsed.filter((item): item is QueuedLoanRequest =>
          !!item && typeof item === 'object'
          && this.isCreateLoanRequest((item as QueuedLoanRequest).request)
          && typeof (item as QueuedLoanRequest).idempotencyKey === 'string');
      }

      // v1 did not persist idempotency keys. Never retry these rows with new keys:
      // they may already have committed before the previous browser lost its response.
      const legacyRaw = localStorage.getItem(LoanComponent.LEGACY_QUICK_QUEUE_KEY);
      const legacy = legacyRaw ? JSON.parse(legacyRaw) as unknown : [];
      if (Array.isArray(legacy)) {
        for (const request of legacy) {
          if (this.isCreateLoanRequest(request)) {
            this.quickQueue.push({ request, idempotencyKey: '', needsReconciliation: true });
          }
        }
        if (this.persistQuickQueue()) {
          localStorage.removeItem(LoanComponent.LEGACY_QUICK_QUEUE_KEY);
        }
      }
      if (this.quickQueueNeedsReconciliationCount > 0) {
        this.quickNotice = 'صف قدیمی کلید یکتای قبلی را ذخیره نکرده بود؛ این موارد خودکار ارسال نمی‌شوند و ابتدا باید وضعیت امانت‌ها را بررسی کنید.';
      }
    } catch {
      this.quickNotice = 'خواندن صف قبلی ممکن نشد؛ برای جلوگیری از ثبت تکراری، ارسال خودکار متوقف شد.';
    }
  }

  async discardReconciledLegacyQueue(): Promise<void> {
    const count = this.quickQueueNeedsReconciliationCount;
    if (!count) return;
    this.quickQueue = this.quickQueue.filter(item => !item.needsReconciliation && !!item.idempotencyKey);
    this.persistQuickQueue();
    this.quickNotice = 'موارد قدیمی از صف محلی حذف شدند؛ سوابق سرور تغییری نکرد.';
  }

  /** Retry only with the original key persisted on each queue item. */
  private readonly flushQuickQueue = async (): Promise<void> => {
    if (this.quickFlushing || !this.quickQueue.length || !isPlatformBrowser(this.platformId) || !navigator.onLine) return;
    this.quickFlushing = true;
    try {
      while (this.quickQueue.length) {
        const [head, ...rest] = this.quickQueue;
        if (head.needsReconciliation || !head.idempotencyKey) {
          this.quickNotice = 'یک مورد از صف قدیمی فاقد کلید امن است؛ پس از تطبیق دستی با فهرست امانت‌ها آن را حذف کنید.';
          break;
        }
        try {
          await firstValueFrom(this.loanService.createLoan(head.request, head.idempotencyKey));
          this.quickQueue = rest;
          if (!this.persistQuickQueue()) {
            this.quickNotice = 'امانت ثبت شد، اما به‌روزرسانی صف محلی ذخیره نشد؛ پیش از بستن صفحه فهرست امانت‌ها را بازخوانی کنید.';
            break;
          }
        } catch {
          this.quickNotice = 'پاسخ ثبت امانت نامطمئن یا ناموفق بود؛ همان کلید محفوظ مانده و در تلاش بعدی دوباره استفاده می‌شود.';
          break;
        }
      }
    } finally {
      this.quickFlushing = false;
    }
    if (!this.quickQueue.length) {
      this.notify('امانت‌های صف آفلاین ثبت شدند.');
      this.loadLoans();
    }
  };

  // --- Row 68: supplementary operations (due date / status with reason) -------

  openLoanOps(loan: BookLoanModel): void {
    this.opsLoan = loan;
    this.opsDueDate = loan.dueDate;
    this.opsStatus = '';
    this.opsReason = '';
    this.opsError = '';
    this.isOpsVisible = true;
  }

  closeLoanOps(): void {
    this.isOpsVisible = false;
    this.opsLoan = null;
  }

  saveOpsDueDate(): void {
    const loan = this.opsLoan;
    if (!loan || this.opsBusy) return;
    if (!this.opsDueDate) { this.opsError = 'تاریخ سررسید جدید را انتخاب کنید.'; return; }
    if (!this.opsReason.trim()) { this.opsError = 'دلیل تغییر سررسید الزامی است.'; return; }
    this.opsBusy = true;
    this.opsError = '';
    this.loanService.updateDueDate(loan.id, this.opsDueDate, this.opsReason.trim())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.opsBusy = false;
          this.notify(`سررسید امانت «${loan.bookTitle}» تغییر کرد.`);
          this.closeLoanOps();
          this.loadLoans();
        },
        error: (err: unknown) => {
          this.opsBusy = false;
          this.opsError = this.describeError(err, 'تغییر سررسید انجام نشد.');
        },
      });
  }

  saveOpsStatus(): void {
    const loan = this.opsLoan;
    if (!loan || this.opsBusy) return;
    if (!this.opsStatus) { this.opsError = 'وضعیت جدید را انتخاب کنید.'; return; }
    if (!this.opsReason.trim()) { this.opsError = 'دلیل تغییر وضعیت الزامی است.'; return; }
    this.opsBusy = true;
    this.opsError = '';
    this.loanService.updateStatus(loan.id, this.opsStatus, this.opsReason.trim())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.opsBusy = false;
          this.notify(`وضعیت امانت «${loan.bookTitle}» تغییر کرد.`);
          this.closeLoanOps();
          this.loadLoans();
        },
        error: (err: unknown) => {
          this.opsBusy = false;
          this.opsError = this.describeError(err, 'تغییر وضعیت انجام نشد.');
        },
      });
  }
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

  /** Row 67 label helper exposed to templates (ops modal, badges). */
  readonly loanStatusLabel = loanStatusLabel;

  /** Status filter options — typed so the control value cannot mix `null` and strings. */
  readonly statusOptions: { value: LoanStatus | null; label: string }[] = [
    { value: null, label: 'همه' },
    { value: 'ON_LOAN', label: 'فعال' },
    { value: 'OVERDUE', label: 'معوق' },
    { value: 'RETURNED', label: 'برگشتی' },
    { value: 'LOST', label: 'گم‌شده' },
    { value: 'DAMAGED', label: 'آسیب‌دیده' },
    { value: 'CLAIMED_RETURNED', label: 'ادعای بازگشت' },
  ];

  // Pagination & Loading state
  /** Persian message of the last failed list request (previously swallowed silently). */
  loadError: string | null = null;

  // Filtering
  filtersForm: FormGroup;
  private loanListSubscription?: Subscription;
  private loanListRequestId = 0;

  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly personSearch$ = new Subject<string>();
  private readonly bookSearch$ = new Subject<string>();

  private formFactory = inject(LoanFormFactory);
  private loanService = inject(BookLoanService);
  private personService = inject(PersonService);
  private bookService = inject(BookService);
  private readonly bookItems = inject(BookItemService);
  private inputDevices = inject(InputDeviceService);
  private readonly reservations = inject(ReservationService);
  private toast = inject(ToastService);
  private confirmation = inject(ConfirmationService);
  private platformId = inject(PLATFORM_ID);

  constructor() {
    super();
    this.loanForm = this.formFactory.createLoanForm();
    this.filtersForm = this.formFactory.createFiltersForm();
    // Row 91: restore the offline quick-desk queue and flush it on reconnect.
    this.restoreQuickQueue();
    if (isPlatformBrowser(this.platformId)) {
      window.addEventListener('online', this.flushQuickQueue);
      this.destroyRef.onDestroy(() => window.removeEventListener('online', this.flushQuickQueue));
    }
  }

  ngOnInit(): void {
    this.setupTableColumns();

    // Command-palette quick action opens the existing validated loan-creation workflow.
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      if (params.get('create') !== 'loan' || this.isLoanModalVisible) return;
      this.openLoanModal();
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { create: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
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
        this.returnScannerAllowed = isKeyboardWedgeAllowed(policy);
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

  /** Visible chips keep applied filters discoverable while the advanced panel is collapsed. */
  get activeLoanFilterChips(): LoanFilterChip[] {
    const filters = this.filtersForm.getRawValue() as {
      personNationalId: string;
      bookIsbn: string;
      status: LoanStatus | null;
      dueDateFrom: string;
      dueDateTo: string;
    };
    const chips: LoanFilterChip[] = [];
    const nationalId = String(filters.personNationalId ?? '').trim();
    const isbn = normalizeIsbn(String(filters.bookIsbn ?? '').trim());
    const dueFrom = String(filters.dueDateFrom ?? '').trim();
    const dueTo = String(filters.dueDateTo ?? '').trim();

    if (nationalId) chips.push({ key: 'personNationalId', label: 'کد ملی', value: nationalId });
    if (isbn) chips.push({ key: 'bookIsbn', label: 'شابک', value: isbn });
    if (filters.status) {
      const label = this.statusOptions.find(option => option.value === filters.status)?.label ?? 'وضعیت';
      chips.push({ key: 'status', label: 'وضعیت', value: label });
    }
    if (dueFrom) chips.push({ key: 'dueDateFrom', label: 'سررسید از', value: dueFrom });
    if (dueTo) chips.push({ key: 'dueDateTo', label: 'سررسید تا', value: dueTo });
    return chips;
  }

  removeLoanFilter(key: LoanFilterKey): void {
    const control = this.filtersForm.get(key);
    if (!control) return;
    control.setValue(key === 'status' ? null : '', { emitEvent: false });
    control.markAsPristine();
    control.markAsUntouched();
    this.filtersForm.updateValueAndValidity({ emitEvent: false });
    this.applyFilters();
  }

  dismissLoanLoadError(): void { this.loadError = null; }

  loadLoans(): void {
    const requestId = ++this.loanListRequestId;
    this.loanListSubscription?.unsubscribe();
    this.isLoadingTable = true;
    this.loadError = null;
    const raw = this.filtersForm.getRawValue();
    const filters: BookLoanFilterModel = {
      ...raw,
      personNationalId: String(raw.personNationalId ?? '').replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
        .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\D/g, ''),
      bookIsbn: normalizeIsbn(String(raw.bookIsbn ?? '')),
    };

    this.loanListSubscription = this.loanService.getLoanList(filters, this.currentPage, this.pageSize)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (requestId !== this.loanListRequestId) return;
          this.loanListSubscription = undefined;
          this.data = response.content;
          this.totalElements = response.totalElements;
          this.isLoadingTable = false;
        },
        error: (error: unknown) => {
          if (requestId !== this.loanListRequestId) return;
          this.loanListSubscription = undefined;
          // Keep the distinction between an empty result and an unavailable list.
          this.data = [];
          this.totalElements = 0;
          this.loadError = apiErrorMessage(error, this.describeError(error));
          this.isLoadingTable = false;
        },
      });
  }

  protected override reloadPage(): void { this.loadLoans(); }

  applyFilters(): void {
    if (this.filtersForm.invalid) {
      this.filtersForm.markAllAsTouched();
      return;
    }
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
        this.scannerInputAllowed = isKeyboardWedgeAllowed(policy);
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
    return keyboardWedgeProfileFor(this.checkoutInputPolicy);
  }

  get returnWedgeProfile(): InputDeviceRuntimeProfile | null {
    return keyboardWedgeProfileFor(this.returnInputPolicy);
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
      this.scanFeedback(false);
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
        const hasFieldErrors = applyApiFieldErrors(this.loanForm, err);
        if (hasFieldErrors && isPlatformBrowser(this.platformId)) {
          focusFirstInvalid(document.querySelector('app-modal') ?? document);
        }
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
    // Row 140: surface return warnings before confirming — overdue fine and
    // other members waiting in the reservation queue for this book.
    const warnings: string[] = [];
    if (loan.status === 'OVERDUE') {
      warnings.push('این امانت دیرکرد دارد و جریمهٔ آن طبق طرح عضو محاسبه می‌شود.');
    }
    try {
      const waiting = await firstValueFrom(this.reservations.getActiveReservations({ bookId: loan.bookId }));
      const others = waiting.filter((r) => r.personId !== loan.personId);
      if (others.length) {
        warnings.push(`این کتاب برای ${others.length} عضو دیگر در صف رزرو است.`);
      }
    } catch {
      // The queue warning is best-effort; a failed lookup must not block returns.
    }
    const confirmed = await this.confirmation.confirm({
      title: 'ثبت بازگشت کتاب',
      message: `آیا از ثبت بازگشت کتاب "${loan.bookTitle}" توسط "${loan.personFirstName} ${loan.personLastName}" مطمئن هستید؟`
        + (warnings.length ? `\nهشدار: ${warnings.join(' ')}` : ''),
      confirmLabel: 'ثبت بازگشت',
    });
    if (!confirmed) {
      return;
    }
    this.loanService.returnLoan(loan.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.scanFeedback(true);
        // Row 140: undo for the last return — reactivates the loan via the
        // operator status endpoint (audited server-side with the reason).
        if (isPlatformBrowser(this.platformId)) {
          this.toast.show('کتاب با موفقیت بازگردانده شد.', {
            actionLabel: 'واگرد',
            duration: 9000,
            onAction: () => this.undoReturn(loan.id),
          });
        } else {
          this.notify('کتاب با موفقیت بازگردانده شد.');
        }
        this.loadLoans();
      },
      error: (err: unknown) => {
        this.scanFeedback(false);
        this.notify(this.describeError(err, 'خطا در ثبت بازگشت کتاب.'));
      },
    });
  }

  /** Row 140: undo the last return by reactivating the loan (reason audited). */
  private undoReturn(loanId: number): void {
    this.loanService.updateStatus(loanId, 'ON_LOAN', 'واگرد بازگشت از میز امانت').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.notify('بازگشت واگرد شد و امانت دوباره فعال است.');
        this.loadLoans();
      },
      error: (err: unknown) => this.notify(this.describeError(err, 'واگرد بازگشت انجام نشد.')),
    });
  }

  // --- Helper methods for display ---
  getStatusClass(status: string): string {
    switch (status) {
      case 'ON_LOAN': return 'status-on-loan';
      case 'RETURNED': return 'status-returned';
      case 'OVERDUE': return 'status-overdue';
      case 'LOST': return 'status-lost';
      case 'DAMAGED': return 'status-damaged';
      case 'CLAIMED_RETURNED': return 'status-claimed';
      default: return '';
    }
  }

  /** Row 67: delegates to the shared label helper (kept for existing callers). */
  translateStatus(status: string): string {
    return loanStatusLabel({ status: status as LoanStatus, dueDate: '' });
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
      this.toast.show(message, { actionLabel: action, duration: 5000 });
    }
  }

  /** Surfaces the backend's error envelope, including the new 409 business conflicts. */
  private describeError(error: unknown, fallback = 'خطای غیرمنتظره. لطفاً دوباره تلاش کنید.'): string {
    const httpError = error as { error?: { message?: string }; message?: string; status?: number };
    // Row 66: keep known circulation conflicts domain-specific, use the shared
    // Problem Details formatter for network, authorization and other failures.
    const readable = httpError?.error?.message ? loanRejectionReason(httpError.error.message) : null;
    if (readable) return readable;
    if (httpError?.status === 409) {
      return apiErrorMessage(error, 'این عملیات با وضعیت فعلی کتاب یا عضو در تضاد است.');
    }
    return apiErrorMessage(error, fallback);
  }
}
