import { HttpClient, HttpParams, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PaginatedResponse } from '../../core/model/paginated-response.model';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { PrintReceiptComponent, ReceiptField } from '../../shared/component/print-receipt/print-receipt.component';
import { ConfirmationService } from '../../shared/service/confirmation.service';
import { formatFaNumber } from '../../core/util/persian-text.util';
import { PendingMutationKeyService } from '../../core/service/pending-mutation-key.service';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { EmptyStateComponent } from '../../shared/component/empty-state/empty-state.component';
import { LoadingStateComponent } from '../../shared/component/loading-state/loading-state.component';
import { PaginationComponent } from '../../shared/component/pagination/pagination.component';
import { SelectComponent } from '../../ui/select/select.component';

interface Fine { id: number; personId: number; personName: string; loanId: number | null; amount: number; paidAmount: number; outstandingAmount: number; waivedAmount: number; currency: string; reason: string; status: string; createdAt: string; }
interface Payment {
  id: number; amount: number; currency: string; method: string; referenceCode: string | null; createdAt: string;
  reversedAt?: string | null; reversedBy?: string | null; reversalReason?: string | null;
}
interface LedgerEntry {
  id: number; entryType: string; amount: number; balanceAfter: number | null; note: string | null;
  createdAt: string; createdBy: string | null; reversesEntryId: number | null; paymentId: number | null;
  reversedByEntryId?: number | null;
}
interface LedgerBackfillResult {
  page: number; scanned: number; imported: number; eligible?: number;
  alreadyHadLedger: number; requiresManualReview: number; hasNext: boolean; limit: number;
}
interface PendingFinePayment { fineId: number; amount: number; method: string; referenceCode: string | null; key: string; }

@Component({ selector: 'app-fines', imports: [FormsModule, PrintReceiptComponent, InlineAlertComponent, EmptyStateComponent, LoadingStateComponent, PaginationComponent, SelectComponent], changeDetection: ChangeDetectionStrategy.Eager, templateUrl: './fines.component.html', styleUrl: './fines.component.css' })
export class FinesComponent implements OnInit {
  private readonly http = inject(HttpClient); private readonly destroy = inject(DestroyRef); private readonly confirm = inject(ConfirmationService);
  private readonly pendingKeys = inject(PendingMutationKeyService);
  private paymentsRequest?: Subscription;
  private ledgerRequest?: Subscription;
  private listRequest?: Subscription;
  private backfillRequest?: Subscription;
  private listRequestId = 0;
  private paymentsRequestId = 0;
  private ledgerRequestId = 0;
  private backfillRequestId = 0;
  private readonly url = `${environment.apiUrl}/fines`;
  fines: Fine[] = []; page = 0; pages = 0; status = ''; loading = false; saving = false; error = ''; listError = ''; message = '';
  receiptFields: ReceiptField[] | null = null;
  showPaymentReceipt(payment: Payment): void { const fine = this.selected; if (!fine) return; this.receiptFields = [{ label: 'شناسه پرداخت', value: String(payment.id) }, { label: 'شناسه جریمه', value: String(fine.id) }, { label: 'عضو', value: fine.personName }, { label: 'مبلغ', value: `${this.money(payment.amount)} ${payment.currency}` }, { label: 'روش', value: this.paymentMethodLabel(payment.method) }, { label: 'شماره مرجع', value: payment.referenceCode || 'ثبت نشده' }, { label: 'تاریخ', value: this.dateTime(payment.createdAt) }]; }
  private readonly maxAmount = 2147483647;
  uncertainCreate = false; uncertainFineId: number | null = null;
  personId: number | null = null; loanId: number | null = null; amount: number | null = null; reason = ''; note = '';
  selected: Fine | null = null; paymentAmount: number | null = null; method = 'CASH'; reference = ''; waiverReason = '';
  pendingPayment: PendingFinePayment | null = null;
  payments: Payment[] = []; ledger: LedgerEntry[] = []; paymentsLoading = false; ledgerLoading = false; paymentsError = ''; ledgerError = '';
  backfillPreview: LedgerBackfillResult | null = null; backfillLoading = false; backfillError = ''; backfillMessage = '';
  backfillPage = 0; readonly backfillLimit = 100;
  adjustmentAmount: number | null = null; adjustmentReason = ''; reversalReason = ''; ledgerSaving = false;
  ngOnInit(): void {
    const pendingCreate = this.pendingKeys.readPending<{
      personId: number; loanId: number | null; amount: number; reason: string | null; note: string | null;
    }>('fine:create');
    if (pendingCreate) {
      this.personId = pendingCreate.payload.personId;
      this.loanId = pendingCreate.payload.loanId;
      this.amount = pendingCreate.payload.amount;
      this.reason = pendingCreate.payload.reason ?? '';
      this.note = pendingCreate.payload.note ?? '';
      this.uncertainCreate = true;
      this.error = 'یک درخواست ثبت جریمه از قبل نتیجهٔ نامعلوم دارد؛ ابتدا سوابق را تطبیق دهید.';
    }
    this.load();
  }
  /** Grouped Persian digits for money amounts (row 125); the currency code still follows. */
  money(value: number | null | undefined): string { return formatFaNumber(value ?? 0); }

  fineStatusLabel(status: string): string {
    switch (status) {
      case 'OUTSTANDING': return 'پرداخت‌نشده';
      case 'PARTIALLY_PAID': return 'پرداخت ناقص';
      case 'PAID': return 'تسویه‌شده';
      case 'WAIVED': return 'بخشوده‌شده';
      default: return 'وضعیت نامشخص';
    }
  }

  paymentMethodLabel(method: string): string {
    switch (method) {
      case 'CASH': return 'نقدی';
      case 'CARD': return 'کارت';
      case 'OTHER': return 'سایر';
      default: return 'نامشخص';
    }
  }

  ledgerEntryTypeLabel(type: string): string {
    switch (type) {
      case 'CHARGE': return 'ثبت بدهی';
      case 'PAYMENT': return 'پرداخت';
      case 'WAIVER': return 'بخشودگی';
      case 'REVERSAL': return 'سند برگشت';
      case 'ADJUSTMENT': return 'تعدیل';
      default: return 'سند دیگر';
    }
  }

  dateTime(value: string | null | undefined): string {
    if (!value) return '---';
    const hasExplicitZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value);
    // Keep an unzoned server LocalDateTime unchanged rather than shifting it by the browser timezone.
    if (!hasExplicitZone) return value.replace('T', ' ');
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return value;
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Tehran',
    }).format(date);
  }
  goToPage(page: number): void {
    if (!Number.isSafeInteger(page) || page < 0 || page >= this.pages || this.loading) return;
    this.load(page);
  }

  dismissError(): void { this.error = ''; }
  dismissListError(): void { this.listError = ''; }
  dismissBackfillError(): void { this.backfillError = ''; }
  dismissPaymentsError(): void { this.paymentsError = ''; }
  dismissLedgerError(): void { this.ledgerError = ''; }

  load(page = 0): void {
    if (!Number.isSafeInteger(page) || page < 0) return;
    const requestId = ++this.listRequestId;
    this.listRequest?.unsubscribe();
    this.loading = true;
    this.listError = '';

    let params = new HttpParams().set('page', page).set('size', 20);
    if (this.status) params = params.set('status', this.status);

    this.listRequest = this.http.get<PaginatedResponse<Fine>>(this.url, { params })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: result => {
          if (requestId !== this.listRequestId) return;
          this.listRequest = undefined;
          this.fines = result.content;
          this.page = result.number;
          this.pages = result.totalPages;
          this.loading = false;
        },
        error: error => {
          if (requestId !== this.listRequestId) return;
          this.listRequest = undefined;
          this.loading = false;
          this.listError = apiErrorMessage(error, 'فهرست جریمه‌ها دریافت نشد.');
        },
      });
  }
  create(): void {
    if (this.saving || this.uncertainCreate) return;
    if (!this.validId(this.personId) || (this.loanId !== null && !this.validId(this.loanId)) || this.amount === null || !Number.isInteger(this.amount) || this.amount <= 0 || this.amount > this.maxAmount || this.reason.length > 255 || this.note.length > 1000) { this.error = 'شناسه‌های مثبت، مبلغ صحیح مثبت در محدودهٔ مجاز و متن‌های کوتاه وارد کنید.'; return; }
    this.saving = true; this.error = ''; this.message = '';
    const payload = {
      personId: this.personId,
      loanId: this.loanId,
      amount: this.amount,
      reason: this.reason.trim() || null,
      note: this.note.trim() || null,
    };
    this.pendingKeys.withKey('fine:create', payload, key =>
      this.http.post<Fine>(this.url, payload, { headers: { 'Idempotency-Key': key } }),
    ).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => {
        this.saving = false; this.uncertainCreate = false;
        this.message = 'جریمه ثبت شد.';
        this.personId = null; this.loanId = null; this.amount = null; this.reason = ''; this.note = '';
        this.load(0);
      },
      error: error => {
        this.saving = false; this.uncertainCreate = true;
        this.error = `${apiErrorMessage(error)} پیش از تکرار، جریمه‌های عضو را بررسی کنید؛ برای همان درخواست همان کلید استفاده می‌شود.`;
      },
    });
  }
  select(fine: Fine): void {
    if (this.saving || this.loading) return;
    if (this.pendingPayment && this.pendingPayment.fineId !== fine.id) {
      this.error = 'ابتدا درخواست پرداخت نامطمئن قبلی را با همان کلید تعیین تکلیف کنید.';
      return;
    }
    this.paymentsRequestId++;
    this.ledgerRequestId++;
    this.paymentsRequest?.unsubscribe();
    this.ledgerRequest?.unsubscribe();
    this.paymentsRequest = undefined;
    this.ledgerRequest = undefined;
    this.paymentsLoading = false;
    this.ledgerLoading = false;
    this.selected = fine; this.receiptFields = null;
    this.paymentAmount = fine.outstandingAmount; this.method = 'CASH'; this.reference = ''; this.waiverReason = '';
    const pendingPay = this.pendingKeys.readPending<{fineId:number;amount:number;method:string;referenceCode:string|null}>(`fine:pay:${fine.id}`);
    if (pendingPay) {
      this.pendingPayment = { ...pendingPay.payload, key: pendingPay.key };
      this.paymentAmount = pendingPay.payload.amount;
      this.method = pendingPay.payload.method;
      this.reference = pendingPay.payload.referenceCode ?? '';
      this.uncertainFineId = fine.id;
    } else if (this.pendingPayment?.fineId === fine.id) {
      this.pendingPayment = null;
    }
    const pendingWaiver = this.pendingKeys.readPending<{fineId:number;reason:string}>(`fine:waive:${fine.id}`);
    if (pendingWaiver) {
      this.waiverReason = pendingWaiver.payload.reason;
      this.uncertainFineId = fine.id;
    }
    this.loadPayments(); this.loadLedger();
  }
  loadPayments(): void {
    const fine = this.selected;
    if (!fine) return;
    const requestId = ++this.paymentsRequestId;
    this.paymentsRequest?.unsubscribe();
    this.paymentsLoading = true;
    this.paymentsError = '';
    this.payments = [];

    this.paymentsRequest = this.http.get<Payment[]>(`${this.url}/${fine.id}/payments`)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: values => {
          if (requestId !== this.paymentsRequestId || this.selected?.id !== fine.id) return;
          this.paymentsRequest = undefined;
          this.payments = values;
          this.paymentsLoading = false;
        },
        error: error => {
          if (requestId !== this.paymentsRequestId || this.selected?.id !== fine.id) return;
          this.paymentsRequest = undefined;
          this.paymentsLoading = false;
          this.paymentsError = apiErrorMessage(error, 'سوابق پرداخت دریافت نشد.');
        },
      });
  }
  loadLedger(): void {
    const fine = this.selected;
    if (!fine) return;
    const requestId = ++this.ledgerRequestId;
    this.ledgerRequest?.unsubscribe();
    this.ledgerLoading = true;
    this.ledgerError = '';
    this.ledger = [];

    this.ledgerRequest = this.http.get<LedgerEntry[]>(`${this.url}/${fine.id}/ledger`)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: values => {
          if (requestId !== this.ledgerRequestId || this.selected?.id !== fine.id) return;
          this.ledgerRequest = undefined;
          this.ledger = values;
          this.ledgerLoading = false;
        },
        error: error => {
          if (requestId !== this.ledgerRequestId || this.selected?.id !== fine.id) return;
          this.ledgerRequest = undefined;
          this.ledgerLoading = false;
          this.ledgerError = apiErrorMessage(error, 'دفتر جریمه دریافت نشد.');
        },
      });
  }
  loadBackfillPreview(page = 0): void {
    if (!Number.isSafeInteger(page) || page < 0 || this.backfillLoading) return;
    const requestId = ++this.backfillRequestId;
    this.backfillRequest?.unsubscribe();
    this.backfillLoading = true;
    this.backfillError = '';
    this.backfillMessage = '';

    const params = new HttpParams().set('page', page).set('limit', this.backfillLimit);
    this.backfillRequest = this.http.get<LedgerBackfillResult>(`${this.url}/ledger/backfill/preview`, { params })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: result => {
          if (requestId !== this.backfillRequestId) return;
          this.backfillRequest = undefined;
          this.backfillPreview = result;
          this.backfillPage = page;
          this.backfillLoading = false;
        },
        error: error => {
          if (requestId !== this.backfillRequestId) return;
          this.backfillRequest = undefined;
          this.backfillLoading = false;
          this.backfillError = apiErrorMessage(error, 'پیش‌نمایش تطبیق دفتر قدیمی دریافت نشد.');
        },
      });
  }

  async runBackfill(): Promise<void> {
    const preview = this.backfillPreview;
    if (!preview || this.backfillLoading || this.ledgerSaving || preview.eligible === 0) return;
    this.backfillLoading = true;
    const ok = await this.askConfirmation({
      title: 'بازسازی دفتر مالی قدیمی',
      message: `برای ${preview.eligible ?? 0} جریمهٔ سازگار از ${preview.scanned} مورد این صفحه سند تاریخی ساخته می‌شود. ${preview.requiresManualReview} مورد ناسازگار بدون تغییر می‌ماند. ادامه؟`,
      confirmLabel: 'بازسازی اسناد سازگار',
    });
    if (ok === null) {
      this.backfillLoading = false;
      this.backfillError = 'پنجرهٔ تأیید باز نشد؛ هیچ سندی ساخته نشد.';
      return;
    }
    if (!ok || this.destroy.destroyed) {
      this.backfillLoading = false;
      return;
    }
    this.backfillLoading = true; this.backfillError = ''; this.backfillMessage = '';
    const params = new HttpParams().set('page', preview.page).set('limit', preview.limit);
    this.http.post<LedgerBackfillResult>(`${this.url}/ledger/backfill`, null, { params })
      .pipe(takeUntilDestroyed(this.destroy)).subscribe({
        next: result => {
          this.backfillLoading = false; this.backfillPreview = result;
          this.backfillMessage = `صفحه ${result.page + 1}: ${result.imported} سند وارد شد، ${result.alreadyHadLedger} مورد قبلاً دفتر داشت و ${result.requiresManualReview} مورد نیازمند بررسی دستی است.`;
          this.loadBackfillPreview(result.page);
          if (this.selected) this.loadLedger();
          this.load(this.page);
        },
        error: error => { this.backfillLoading = false; this.backfillError = apiErrorMessage(error, 'بازسازی دفتر انجام نشد.'); },
      });
  }

  async adjustLedger(): Promise<void> {
    const fine = this.selected;
    const amount = this.adjustmentAmount;
    const reason = this.adjustmentReason.trim();
    if (!fine || this.ledgerSaving || amount === null || !Number.isSafeInteger(amount)
        || amount === 0 || Math.abs(amount) > this.maxAmount || !reason || reason.length > 500) {
      this.error = 'مبلغ تعدیل باید عدد صحیح غیرصفر و دلیل آن حداکثر ۵۰۰ نویسه باشد.';
      return;
    }
    const payload = { fineId: fine.id, amount, reason };
    this.ledgerSaving = true;
    const ok = await this.askConfirmation({
      title: 'تعدیل مبلغ جریمه',
      message: `مبلغ جریمه به اندازهٔ ${amount} ریال ${amount > 0 ? 'افزایش' : 'کاهش'} می‌یابد. این تغییر در دفتر ثبت می‌شود. ادامه؟`,
      confirmLabel: 'ثبت تعدیل',
    });
    if (ok === null) {
      this.ledgerSaving = false;
      this.error = 'پنجرهٔ تأیید باز نشد؛ هیچ تعدیلی ثبت نشد.';
      return;
    }
    if (!ok || this.destroy.destroyed || this.selected?.id !== fine.id) {
      this.ledgerSaving = false;
      return;
    }
    this.error = '';
    this.pendingKeys.withKey(`fine:ledger:adjust:${fine.id}`, payload, key =>
      this.http.post<LedgerEntry>(`${this.url}/${fine.id}/ledger/adjustments`, {
        amount, reason,
      }, { headers: { 'Idempotency-Key': key } }),
    ).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => {
        this.ledgerSaving = false; this.adjustmentAmount = null; this.adjustmentReason = '';
        this.message = 'تعدیل در دفتر مالی ثبت شد.'; this.loadLedger(); this.load(this.page);
      },
      error: error => { this.ledgerSaving = false; this.error = apiErrorMessage(error, 'تعدیل ثبت نشد؛ پیش از تکرار دفتر را بازخوانی کنید.'); this.loadLedger(); },
    });
  }

  async reverseLedgerEntry(entry: LedgerEntry): Promise<void> {
    const fine = this.selected;
    const reason = this.reversalReason.trim();
    if (!fine || this.ledgerSaving || entry.entryType === 'REVERSAL' || entry.reversedByEntryId
        || !['CHARGE', 'PAYMENT', 'WAIVER', 'ADJUSTMENT'].includes(entry.entryType)
        || !reason || reason.length > 500) {
      this.error = 'سند قابل برگشت نیست یا دلیل معتبر وارد نشده است.';
      return;
    }
    this.ledgerSaving = true;
    const ok = await this.askConfirmation({
      title: 'برگشت سند دفتر',
      message: `سند شمارهٔ ${entry.id} از نوع ${entry.entryType} معکوس شود؟ برگشت، یک سند جدید می‌سازد و سند اصلی را حذف نمی‌کند.`,
      confirmLabel: 'ثبت سند برگشت',
    });
    if (ok === null) {
      this.ledgerSaving = false;
      this.error = 'پنجرهٔ تأیید باز نشد؛ هیچ سندی برگشت نخورد.';
      return;
    }
    if (!ok || this.destroy.destroyed || this.selected?.id !== fine.id) {
      this.ledgerSaving = false;
      return;
    }
    this.error = '';
    const payload = { fineId: fine.id, entryId: entry.id, reason };
    this.pendingKeys.withKey(`fine:ledger:reverse:${fine.id}:${entry.id}`, payload, key =>
      this.http.post<LedgerEntry>(`${this.url}/${fine.id}/ledger/${entry.id}/reverse`, { reason }, {
        headers: { 'Idempotency-Key': key },
      }),
    ).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => {
        this.ledgerSaving = false; this.reversalReason = '';
        this.message = 'سند برگشت ثبت شد؛ سند اصلی حفظ شده است.'; this.loadLedger(); this.load(this.page);
      },
      error: error => { this.ledgerSaving = false; this.error = apiErrorMessage(error, 'برگشت سند انجام نشد؛ دفتر را بازخوانی کنید.'); this.loadLedger(); },
    });
  }

  private async askConfirmation(options: { title: string; message: string; confirmLabel: string }): Promise<boolean | null> {
    try {
      return await this.confirm.confirm(options);
    } catch {
      return null;
    }
  }

  private validId(value: number | null): boolean { return value !== null && Number.isSafeInteger(value) && value > 0; }
  /** کاربر سوابق را بررسی کرده است → پرچم نامعلومی و خطای ایستا با هم پاک می‌شوند (ردیف ۱۶۷). */
  acknowledgeCreate(): void {
    // The operator has checked the member's fine history. Clear only after this explicit acknowledgement.
    this.pendingKeys.clearPending('fine:create');
    this.uncertainCreate = false;
    this.error = '';
  }
  acknowledgeUncertainFine(): void { this.uncertainFineId = null; this.error = ''; this.message = 'برای تکرار عملیات نامطمئن، همان مبلغ، روش و شماره مرجع را حفظ کنید؛ سرور همان کلید قبلی را دریافت می‌کند.'; }
  async pay(): Promise<void> {
    const fine = this.selected;
    const amount = this.paymentAmount;
    const referenceCode = this.reference.trim() || null;
    if (!fine || this.saving || this.uncertainFineId === fine.id || amount === null
        || !Number.isInteger(amount) || amount <= 0 || amount > this.maxAmount
        || amount > fine.outstandingAmount || this.reference.length > 100) {
      this.error = 'مبلغ پرداخت باید صحیح، مثبت و حداکثر برابر مانده باشد.';
      return;
    }

    let pending = this.pendingPayment;
    if (pending) {
      if (pending.fineId !== fine.id || pending.amount !== amount
          || pending.method !== this.method || pending.referenceCode !== referenceCode) {
        this.error = 'درخواست پرداخت قبلی هنوز تعیین تکلیف نشده است؛ مبلغ، روش یا شماره مرجع را تغییر ندهید و همان درخواست را تکرار کنید.';
        return;
      }
    } else {
      pending = {
        fineId: fine.id,
        amount,
        method: this.method,
        referenceCode,
        key: this.pendingKeys.keyFor(`fine:pay:${fine.id}`, { fineId: fine.id, amount, method: this.method, referenceCode }),
      };
    }

    this.saving = true;
    const ok = await this.askConfirmation({
      title: 'ثبت پرداخت',
      message: `پرداخت ${amount} ${fine.currency} برای جریمهٔ ${fine.id} ثبت شود؟`,
      confirmLabel: 'ثبت پرداخت',
    });
    if (ok === null) {
      this.saving = false;
      this.error = 'پنجرهٔ تأیید باز نشد؛ پرداختی ثبت نشد.';
      return;
    }
    if (!ok || this.destroy.destroyed || this.selected?.id !== fine.id) {
      this.saving = false;
      return;
    }

    this.pendingPayment = pending;
    this.error = '';
    this.message = '';
    this.http.post<Fine>(`${this.url}/${fine.id}/pay`, {
      amount: pending.amount,
      method: pending.method,
      referenceCode: pending.referenceCode,
    }, {
      headers: { 'Idempotency-Key': pending.key },
    }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: updated => {
        this.saving = false;
        this.pendingKeys.complete(`fine:pay:${fine.id}`, {
          fineId: fine.id, amount: pending.amount, method: pending.method, referenceCode: pending.referenceCode,
        });
        this.pendingPayment = null;
        this.uncertainFineId = null;
        this.message = 'پرداخت ثبت شد.';
        this.select(updated);
        this.load(this.page);
      },
      error: error => {
        this.saving = false;
        if (error instanceof HttpErrorResponse && error.status >= 400
            && error.status < 500 && error.status !== 409) {
          this.pendingKeys.clearPending(`fine:pay:${fine.id}`);
          this.pendingPayment = null;
          this.uncertainFineId = null;
        } else {
          this.uncertainFineId = fine.id;
        }
        this.error = `${apiErrorMessage(error)} ${this.pendingPayment ? 'پیش از تلاش مجدد، پرداخت‌ها و مانده را بررسی کنید؛ برای تکرار همین درخواست، همان کلید استفاده می‌شود.' : 'درخواست رد شد؛ ورودی را اصلاح و دوباره تلاش کنید.'}`;
        this.load(this.page);
      },
    });
  }
  async waive(): Promise<void> {
    const fine = this.selected; if (!fine || this.saving || this.uncertainFineId === fine.id || this.pendingPayment?.fineId === fine.id || !this.waiverReason.trim() || this.waiverReason.length > 500) { this.error = 'دلیل بخشودگی را وارد کنید.'; return; }
    this.saving = true;
    const ok = await this.askConfirmation({ title: 'بخشودگی جریمه', message: `ماندهٔ جریمهٔ ${fine.id} بخشوده شود؟`, confirmLabel: 'بخشودگی' });
    if (ok === null) {
      this.saving = false;
      this.error = 'پنجرهٔ تأیید باز نشد؛ بخشودگی ثبت نشد.';
      return;
    }
    if (!ok || this.destroy.destroyed || this.selected?.id !== fine.id) { this.saving = false; return; }
    const payload = { fineId: fine.id, reason: this.waiverReason.trim() };
    this.pendingKeys.withKey(`fine:waive:${fine.id}`, payload, key =>
      this.http.post<Fine>(`${this.url}/${fine.id}/waive`, { reason: payload.reason }, {
        headers: { 'Idempotency-Key': key },
      }),
    ).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: updated => {
        this.saving = false;
        this.pendingKeys.complete(`fine:waive:${fine.id}`, payload);
        this.uncertainFineId = null;
        this.message = 'بخشودگی ثبت شد.';
        this.select(updated); this.load(this.page);
      },
      error: error => {
        this.saving = false; this.uncertainFineId = fine.id;
        this.error = `${apiErrorMessage(error)} نتیجهٔ بخشودگی را پیش از تلاش دوباره از سرور بررسی کنید؛ همان کلید حفظ شده است.`;
        this.load(this.page);
      },
    });
  }
}
