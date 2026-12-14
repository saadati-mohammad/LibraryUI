export type BookItemStatus = 'AVAILABLE' | 'ON_LOAN' | 'ON_HOLD_SHELF' | 'IN_REPAIR' | 'LOST' | 'WITHDRAWN';

export interface BookItem {
  id: number;
  bookId: number;
  workId?: number | null;
  workTitle?: string | null;
  bookTitle: string;
  barcode: string;
  status: BookItemStatus;
  locationCode: string | null;
  conditionNote: string | null;
  active: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface CreateBookItem {
  bookId: number;
  barcode: string;
  locationCode?: string;
  conditionNote?: string;
}

export const BOOK_ITEM_STATUS_LABEL: Record<BookItemStatus, string> = {
  AVAILABLE: 'موجود', ON_LOAN: 'در امانت', ON_HOLD_SHELF: 'کنارگذاشته برای رزرو',
  IN_REPAIR: 'در تعمیر', LOST: 'مفقود', WITHDRAWN: 'خارج از گردش',
};
