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

interface Fine { id: number; personId: number; personName: string; loanId: number | null; amount: number; paidAmount: number; outstandingAmount: number; waivedAmount: number; currency: string; reason: string; status: string; createdAt: string; }
interface Payment { id: number; amount: number; currency: string; method: string; referenceCode: string | null; createdAt: string; }
interface LedgerEntry { id: number; entryType: string; amount: number; balanceAfter: number | null; note: string | null; createdAt: string; createdBy: string | null; reversesEntryId: number | null; }
interface PendingFinePayment { fineId: number; amount: number; method: string; referenceCode: string | null; key: string; }

@Component({ selector: 'app-fines', imports: [FormsModule, PrintReceiptComponent], changeDetection: ChangeDetectionStrategy.Eager, templateUrl: './fines.component.html', styles: [`
.page{max-width:1100px;margin:auto;padding:1.5rem 1rem 4rem}.panel{background:var(--app-light-bg-secondary);color:var(--app-light-text-primary);border:1px solid var(--app-light-border-color);border-radius:12px;padding:1rem;margin-block:1rem}.row{display:flex;flex-wrap:wrap;align-items:end;gap:.75rem}.record{border-block-start:1px solid var(--app-light-border-color);padding-block:1rem}label{display:grid;gap:.3rem}input,select{min-height:44px;padding:.5rem;border:1px solid var(--app-light-border-color-stronger);border-radius:6px;color:inherit;background:inherit}button{min-height:44px;padding:.5rem 1rem;border:0;border-radius:6px;background:var(--app-brand-primary);color:var(--app-on-brand);cursor:pointer}button:disabled{opacity:.55}.error{border:2px solid var(--app-danger-text);padding:.6rem}
`] })
export class FinesComponent implements OnInit {
  private readonly http = inject(HttpClient); private readonly destroy = inject(DestroyRef); private readonly confirm = inject(ConfirmationService);
  private paymentsRequest?: Subscription; private ledgerRequest?: Subscription;
  private readonly url = `${environment.apiUrl}/fines`;
  fines: Fine[] = []; page = 0; pages = 0; status = ''; loading = false; saving = false; error = ''; listError = ''; message = '';
  receiptFields: ReceiptField[] | null = null;
  showPaymentReceipt(payment: Payment): void { const fine = this.selected; if (!fine) return; this.receiptFields = [{ label: 'شناسه پرداخت', value: String(payment.id) }, { label: 'شناسه جریمه', value: String(fine.id) }, { label: 'عضو', value: fine.personName }, { label: 'مبلغ', value: `${payment.amount} ${payment.currency}` }, { label: 'روش', value: payment.method }, { label: 'شماره مرجع', value: payment.referenceCode || 'ثبت نشده' }, { label: 'تاریخ', value: payment.createdAt }]; }
  private readonly maxAmount = 2147483647;
  uncertainCreate = false; uncertainFineId: number | null = null;
  personId: number | null = null; loanId: number | null = null; amount: number | null = null; reason = ''; note = '';
  selected: Fine | null = null; paymentAmount: number | null = null; method = 'CASH'; reference = ''; waiverReason = '';
  pendingPayment: PendingFinePayment | null = null;
  payments: Payment[] = []; ledger: LedgerEntry[] = []; paymentsLoading = false; ledgerLoading = false; paymentsError = ''; ledgerError = '';
  ngOnInit(): void { this.load(); }
  /** Grouped Persian digits for money amounts (row 125); the currency code still follows. */
  money(value: number | null | undefined): string { return formatFaNumber(value ?? 0); }
  load(page = 0): void {
    if (this.loading) return; this.loading = true; this.listError = '';
    let params = new HttpParams().set('page', page).set('size', 20);
    if (this.status) params = params.set('status', this.status);
    this.http.get<PaginatedResponse<Fine>>(this.url, { params }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: result => { this.fines = result.content; this.page = result.number; this.pages = result.totalPages; this.loading = false; },
      error: error => { this.loading = false; this.listError = apiErrorMessage(error, 'فهرست جریمه‌ها دریافت نشد.'); },
    });
  }
  create(): void {
    if (this.saving || this.uncertainCreate) return;
    if (!this.validId(this.personId) || (this.loanId !== null && !this.validId(this.loanId)) || this.amount === null || !Number.isInteger(this.amount) || this.amount <= 0 || this.amount > this.maxAmount || this.reason.length > 255 || this.note.length > 1000) { this.error = 'شناسه‌های مثبت، مبلغ صحیح مثبت در محدودهٔ مجاز و متن‌های کوتاه وارد کنید.'; return; }
    this.saving = true; this.error = ''; this.message = '';
    this.http.post<Fine>(this.url, { personId: this.personId, loanId: this.loanId, amount: this.amount, reason: this.reason.trim() || null, note: this.note.trim() || null }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => { this.saving = false; this.message = 'جریمه ثبت شد.'; this.personId = null; this.loanId = null; this.amount = null; this.reason = ''; this.note = ''; this.load(0); },
      error: error => { this.saving = false; this.uncertainCreate = true; this.error = `${apiErrorMessage(error)} پیش از تکرار، جریمه‌های عضو را بررسی کنید.`; },
    });
  }
  select(fine: Fine): void { if (this.saving || this.loading) return; if (this.pendingPayment && this.pendingPayment.fineId !== fine.id) { this.error = 'ابتدا درخواست پرداخت نامطمئن قبلی را با همان کلید تعیین تکلیف کنید.'; return; } this.paymentsRequest?.unsubscribe(); this.ledgerRequest?.unsubscribe(); this.paymentsLoading = false; this.ledgerLoading = false; this.selected = fine; this.receiptFields = null; this.paymentAmount = fine.outstandingAmount; this.method = 'CASH'; this.reference = ''; this.waiverReason = ''; this.loadPayments(); this.loadLedger(); }
  loadPayments(): void {
    const fine = this.selected; if (!fine || this.paymentsLoading) return; this.paymentsLoading = true; this.paymentsError = ''; this.payments = [];
    this.paymentsRequest = this.http.get<Payment[]>(`${this.url}/${fine.id}/payments`).pipe(takeUntilDestroyed(this.destroy)).subscribe({ next: values => { if (this.selected?.id === fine.id) this.payments = values; this.paymentsLoading = false; }, error: error => { this.paymentsLoading = false; this.paymentsError = apiErrorMessage(error); } });
  }
  loadLedger(): void {
    const fine = this.selected; if (!fine || this.ledgerLoading) return; this.ledgerLoading = true; this.ledgerError = ''; this.ledger = [];
    this.ledgerRequest = this.http.get<LedgerEntry[]>(`${this.url}/${fine.id}/ledger`).pipe(takeUntilDestroyed(this.destroy)).subscribe({ next: values => { if (this.selected?.id === fine.id) this.ledger = values; this.ledgerLoading = false; }, error: error => { this.ledgerLoading = false; this.ledgerError = apiErrorMessage(error); } });
  }
  private validId(value: number | null): boolean { return value !== null && Number.isSafeInteger(value) && value > 0; }
  /** کاربر سوابق را بررسی کرده است → پرچم نامعلومی و خطای ایستا با هم پاک می‌شوند (ردیف ۱۶۷). */
  acknowledgeCreate(): void { this.uncertainCreate = false; this.error = ''; }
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
        key: crypto.randomUUID(),
      };
    }

    this.saving = true;
    const ok = await this.confirm.confirm({
      title: 'ثبت پرداخت',
      message: `پرداخت ${amount} ${fine.currency} برای جریمهٔ ${fine.id} ثبت شود؟`,
      confirmLabel: 'ثبت پرداخت',
    });
    if (!ok || this.destroy.destroyed) {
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
    this.saving = true; const ok = await this.confirm.confirm({ title: 'بخشودگی جریمه', message: `ماندهٔ جریمهٔ ${fine.id} بخشوده شود؟`, confirmLabel: 'بخشودگی' });
    if (!ok || this.destroy.destroyed) { this.saving = false; return; }
    this.http.post<Fine>(`${this.url}/${fine.id}/waive`, { reason: this.waiverReason.trim() }).pipe(takeUntilDestroyed(this.destroy)).subscribe({ next: updated => { this.saving = false; this.message = 'بخشودگی ثبت شد.'; this.select(updated); this.load(this.page); }, error: error => { this.saving = false; this.uncertainFineId = fine.id; this.error = `${apiErrorMessage(error)} نتیجهٔ بخشودگی را پیش از تلاش دوباره از سرور بررسی کنید.`; this.load(this.page); } });
  }
}
