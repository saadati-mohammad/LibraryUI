import { loanRejectionReason, loanStatusLabel, NEAR_DUE_DAYS } from './bookLoanModel';

describe('loanStatusLabel (row 67)', () => {
  const now = new Date(2026, 0, 10); // 2026-01-10 local

  it('labels server statuses in Persian', () => {
    expect(loanStatusLabel({ status: 'RETURNED', dueDate: '2026-01-01' }, now)).toBe('برگشتی');
    expect(loanStatusLabel({ status: 'OVERDUE', dueDate: '2026-01-01' }, now)).toBe('معوق');
    expect(loanStatusLabel({ status: 'LOST', dueDate: '2026-01-01' }, now)).toBe('گم‌شده');
    expect(loanStatusLabel({ status: 'DAMAGED', dueDate: '2026-01-01' }, now)).toBe('آسیب‌دیده');
    expect(loanStatusLabel({ status: 'CLAIMED_RETURNED', dueDate: '2026-01-01' }, now)).toBe('ادعای بازگشت');
  });

  it('derives نزدیک سررسید within the near-due window only', () => {
    expect(loanStatusLabel({ status: 'ON_LOAN', dueDate: '2026-01-10' }, now)).toBe('نزدیک سررسید');
    expect(loanStatusLabel({ status: 'ON_LOAN', dueDate: '2026-01-13' }, now)).toBe('نزدیک سررسید');
    expect(
      loanStatusLabel(
        { status: 'ON_LOAN', dueDate: new Date(2026, 0, 10 + NEAR_DUE_DAYS + 1).toISOString().slice(0, 10) },
        now,
      ),
    ).toBe('فعال');
    expect(loanStatusLabel({ status: 'ON_LOAN', dueDate: '2026-02-01' }, now)).toBe('فعال');
  });

  it('falls back to فعال for unparsable due dates', () => {
    expect(loanStatusLabel({ status: 'ON_LOAN', dueDate: '' }, now)).toBe('فعال');
  });
});

describe('loanRejectionReason (row 66)', () => {
  it('maps backend borrowing blocks to readable Persian reasons', () => {
    expect(loanRejectionReason('Member has reached the maximum number of active loans (5).'))
      .toContain('سقف تعداد امانت');
    expect(loanRejectionReason('Member has outstanding fines (120000) and cannot borrow/renew until settled.'))
      .toContain('جریمهٔ باز');
    expect(loanRejectionReason('This book is reserved for another member in the reservation queue.'))
      .toContain('رزرو شده');
    expect(loanRejectionReason('Person is not active and cannot borrow books.'))
      .toContain('فعال نیست');
    expect(loanRejectionReason('No copies of this book are currently available.'))
      .toContain('موجود نیست');
  });

  it('returns null for unknown messages so callers keep the server text', () => {
    expect(loanRejectionReason('Something completely different happened.')).toBeNull();
  });
});
