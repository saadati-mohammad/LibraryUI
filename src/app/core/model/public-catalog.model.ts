export interface PublicBook {
  workId?: number | null; workTitle?: string | null;
  id: number;
  title: string;
  author: string;
  publisher: string | null;
  isbn13: string | null;
  summary: string | null;
  description: string | null;
  subject: string | null;
  publicationDate: string | null;
  pageCount: number | null;
  language: string | null;
  edition: string | null;
  copyCount: number | null;
  /** Sent when the projection exposes it; drives the «موجود از کل» badge (row 76). */
  availableCopies?: number | null;
  /** Sent when the projection exposes it; enables the popularity sort (row 134). */
  loanCount?: number | null;
  hasCover: boolean;
}

export interface PublicCategory {
  name: string;
  titleCount: number;
}

export interface MemberProfile {
  id: number; firstName: string; lastName: string; email: string; phone: string | null;
  membershipDate: string | null; membershipType: string | null; active: boolean;
  membershipPlanCode?: string | null; membershipPlanName?: string | null;
  loanDays?: number | null; maxLoans?: number | null; maxRenewals?: number | null;
  maxReservations?: number | null; finePerDay?: number | null;
}
export interface MemberLoan {
  id: number; title: string; author: string; loanDate: string; dueDate: string;
  returnDate: string | null; status: 'ON_LOAN' | 'OVERDUE' | 'RETURNED' | 'LOST' | 'DAMAGED' | 'CLAIMED_RETURNED';
}
export interface MemberFine {
  id: number;
  loanId: number | null;
  amount: number;
  paidAmount: number;
  outstandingAmount: number;
  waivedAmount: number;
  currency: string;
  reason: string;
  status: 'OUTSTANDING' | 'PARTIALLY_PAID' | 'PAID' | 'WAIVED';
  createdAt: string;
  paidAt: string | null;
  waivedAt: string | null;
  waivedReason: string | null;
  note: string | null;
}

export interface MemberReservation {
  workId?: number | null; workTitle?: string | null;
  id: number; bookId: number; title: string; author: string;
  reservationDate: string; expiryDate: string | null; status: string;
  queuePosition?: number | null; pickupLocation?: string | null;
  pickupExpiryDate?: string | null; suspendedUntil?: string | null;
}
