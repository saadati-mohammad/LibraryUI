import { buildHolidayMonth } from './library-configuration.component';

describe('buildHolidayMonth (rows 74/188)', () => {
  const holidays = [
    { date: '2026-03-21', name: 'نوروز', recurring: true },
    { date: '2026-03-22', name: 'تعطیل رسمی', recurring: false },
  ];

  it('builds a Saturday-first 6x7 grid containing the month', () => {
    const cells = buildHolidayMonth(2026, 2, holidays); // March 2026
    expect(cells).toHaveLength(42);
    expect(cells.filter((c) => c.inMonth)).toHaveLength(31);
    // 2026-03-01 is a Sunday → first Saturday-first cell is 2026-02-28.
    expect(cells[0].dateKey).toBe('2026-02-28');
    expect(cells[0].inMonth).toBe(false);
  });

  it('marks exact-date holidays inside the month', () => {
    const cells = buildHolidayMonth(2026, 2, holidays);
    const cell = cells.find((c) => c.dateKey === '2026-03-22');
    expect(cell?.holidayName).toBe('تعطیل رسمی');
  });

  it('marks recurring holidays by month/day in other years', () => {
    const cells = buildHolidayMonth(2027, 2, holidays);
    const cell = cells.find((c) => c.dateKey === '2027-03-21');
    expect(cell?.holidayName).toBe('نوروز');
    // The non-recurring 2026-03-22 must not leak into 2027.
    expect(cells.find((c) => c.dateKey === '2027-03-22')?.holidayName).toBeNull();
  });

  it('returns no holiday names for an empty list', () => {
    const cells = buildHolidayMonth(2026, 0, []);
    expect(cells.every((c) => c.holidayName === null)).toBe(true);
  });
});
