export type LoanStatus = 'ON_LOAN' | 'RETURNED' | 'OVERDUE';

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