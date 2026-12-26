export type LoanStatus = 'ON_LOAN' | 'RETURNED' | 'OVERDUE' | 'LOST' | 'DAMAGED' | 'CLAIMED_RETURNED';

/** Days before the due date at which an on-loan book counts as «نزدیک سررسید» (row 67). */
export const NEAR_DUE_DAYS = 3;

/**
 * Row 67: human-readable loan state. The server status is authoritative for
 * RETURNED/OVERDUE/LOST/DAMAGED/CLAIMED_RETURNED; «نزدیک سررسید» is derived
 * locally from the due date so operators see urgency without a server field.
 */
export function loanStatusLabel(
  loan: Pick<BookLoanModel, 'status' | 'dueDate'>,
  now: Date = new Date(),
): string {
  switch (loan.status) {
    case 'RETURNED':
      return 'برگشتی';
    case 'OVERDUE':
      return 'معوق';
    case 'LOST':
      return 'گم‌شده';
    case 'DAMAGED':
      return 'آسیب‌دیده';
    case 'CLAIMED_RETURNED':
      return 'ادعای بازگشت';
    default: {
      const due = new Date(`${loan.dueDate}T00:00:00`);
      if (!Number.isNaN(due.getTime())) {
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const days = Math.floor((due.getTime() - startOfToday.getTime()) / 86_400_000);
        if (days >= 0 && days <= NEAR_DUE_DAYS) return 'نزدیک سررسید';
      }
      return 'فعال';
    }
  }
}

/**
 * Row 66: map the backend's English rejection messages to a readable Persian
 * reason. Matching is by stable backend phrases; unknown messages return null
 * so the caller can fall back to the raw server text.
 */
export function loanRejectionReason(message: string): string | null {
  if (/maximum number of active loans/i.test(message)) return 'سقف تعداد امانت فعال عضو رسیده است.';
  if (/outstanding fines/i.test(message)) return 'عضو جریمهٔ باز دارد و تا تسویه نمی‌تواند امانت بگیرد.';
  if (/reserved for another member/i.test(message)) return 'این کتاب برای عضو دیگری رزرو شده است.';
  if (/active reservation queue/i.test(message)) return 'این کتاب در صف رزرو عضو دیگری است.';
  if (/not active and cannot borrow/i.test(message)) return 'عضو فعال نیست و امکان امانت ندارد.';
  if (/no copies .* available/i.test(message)) return 'نسخهٔ آزادی از این کتاب موجود نیست.';
  if (/has already been returned/i.test(message)) return 'این امانت قبلاً برگشت خورده است.';
  if (/cannot be renewed/i.test(message) && /returned/i.test(message)) return 'امانت برگشتی قابل تمدید نیست.';
  if (/must be returned or resolved before renewal/i.test(message)) return 'امانت معوق ابتدا باید برگشت یا تعیین تکلیف شود.';
  if (/renewal limit/i.test(message)) return 'سقف دفعات تمدید این امانت پر شده است.';
  if (/not active and cannot be loaned/i.test(message)) return 'این کتاب فعال نیست و امانت داده نمی‌شود.';
  if (/does not belong to the selected book/i.test(message)) return 'نسخهٔ انتخاب‌شده متعلق به این کتاب نیست.';
  if (/book item is not active/i.test(message)) return 'نسخهٔ انتخاب‌شده فعال نیست.';
  return null;
}

export interface BookLoanModel {
  id: number;
  loanDate: string;
  dueDate: string;
  returnDate: string | null;
  status: LoanStatus;
  notes: string | null;
  personId: number;
  personFirstName: string;
  personLastName: string;
  bookId: number;
  workId?: number | null;
  workTitle?: string | null;
  bookTitle: string;
  renewalCount?: number | null;
  lastRenewedAt?: string | null;
  /** Legacy title-level loans may omit these fields or return null. */
  bookItemId?: number | null;
  bookItemBarcode?: string | null;
}

export interface BookLoanFilterModel {
  personNationalId?: string;
  bookIsbn?: string;
  status?: LoanStatus | null;
  dueDateFrom?: string;
  dueDateTo?: string;
}

export interface CreateLoanRequest {
  personId: number;
  bookId: number;
  notes?: string;
  bookItemId?: number | null;
  bookItemBarcode?: string | null;
}