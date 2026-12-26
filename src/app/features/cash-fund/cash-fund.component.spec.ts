import { summarizeCashSessions } from './cash-fund.component';

describe('summarizeCashSessions (row 149)', () => {
  const today = new Date(2026, 0, 10, 12, 0, 0);
  const session = (overrides: Partial<Parameters<typeof summarizeCashSessions>[0][number]> = {}) => ({
    id: 1,
    openedBy: 'admin',
    closedBy: null,
    openedAt: '2026-01-10T08:00:00',
    closedAt: null,
    openingAmount: 1000,
    closingAmount: null,
    note: null,
    ...overrides,
  });

  it('sums closing amounts and differences for sessions closed today only', () => {
    const summary = summarizeCashSessions([
      session({ id: 1, closedAt: '2026-01-10T10:00:00', closingAmount: 1500 }),
      session({ id: 2, closedAt: '2026-01-10T11:00:00', openingAmount: 500, closingAmount: 400 }),
      session({ id: 3, closedAt: '2026-01-09T11:00:00', closingAmount: 9999 }),
      session({ id: 4 }),
    ], today);
    expect(summary.closedToday).toBe(2);
    expect(summary.closingTotal).toBe(1900);
    expect(summary.differenceTotal).toBe(400);
  });

  it('returns zeros when nothing closed today', () => {
    expect(summarizeCashSessions([session()], today)).toEqual({
      closedToday: 0,
      closingTotal: 0,
      differenceTotal: 0,
    });
  });
});
