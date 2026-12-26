import { SimpleChange } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ListComponent, TableColumn } from './list.component';

interface TestRow { id: number; name: string; desc: string }
const rows: TestRow[] = [
  { id: 1, name: 'الف', desc: 'توضیح طولانی اول' },
  { id: 2, name: 'ب', desc: 'توضیح طولانی دوم' },
];
const columns: TableColumn<TestRow>[] = [
  { columnDef: 'name', header: 'نام', sortKey: 'name', cell: (r) => r.name },
  { columnDef: 'desc', header: 'توضیح', truncate: true, cell: (r) => r.desc },
];

describe('ListComponent (rows 30/31/119)', () => {
  let fixture: ComponentFixture<ListComponent>;
  let host: HTMLElement;

  function setup(inputs: Partial<ListComponent> = {}, data: TestRow[] = rows) {
    TestBed.configureTestingModule({
      imports: [ListComponent],
      providers: [provideRouter([])],
    });
    fixture = TestBed.createComponent(ListComponent);
    const cmp = fixture.componentInstance;
    // Drive the same path the template binding takes: set inputs, then the
    // ngOnChanges branch rebuilds the table with the new display options.
    Object.assign(cmp, { columns, data, ...inputs });
    cmp.ngOnChanges({ data: new SimpleChange([], data, true), columns: new SimpleChange([], columns, true) });
    fixture.detectChanges();
    host = fixture.nativeElement as HTMLElement;
    return cmp;
  }

  beforeEach(() => localStorage.clear());

  it('hides/shows columns and persists the layout in localStorage', () => {
    const cmp = setup({ storageKey: 'test-list' });
    cmp.hideColumn('desc');
    fixture.detectChanges();
    expect(host.querySelectorAll('th').length).toBe(1);
    const saved = JSON.parse(localStorage.getItem('library.list.test-list') ?? '{}') as { hidden: string[] };
    expect(saved.hidden).toEqual(['desc']);
    cmp.showColumn('desc');
    fixture.detectChanges();
    expect(host.querySelectorAll('th').length).toBe(2);
  });

  it('cycles sorting asc → desc → none and emits the server sort', () => {
    const cmp = setup({ storageKey: 'test-list' });
    const events: unknown[] = [];
    cmp.sortChange.subscribe(e => events.push(e));
    const col = columns[0];
    cmp.cycleSort(col);
    cmp.cycleSort(col);
    cmp.cycleSort(col);
    expect(events).toEqual([
      { columnDef: 'name', sortKey: 'name', direction: 'asc' },
      { columnDef: 'name', sortKey: 'name', direction: 'desc' },
      { columnDef: 'name', sortKey: 'name', direction: '' },
    ]);
    // Header aria-sort follows the state.
    cmp.cycleSort(col);
    expect(fixture.componentInstance.sortAria(col)).toBe('ascending');
  });

  it('accumulates row selection across select-all and single toggles', () => {
    const cmp = setup({ selectable: true });
    expect(host.querySelectorAll('td input[type="checkbox"]').length).toBe(2);
    cmp.toggleAll(true);
    expect(cmp.selectedRows.size).toBe(2);
    cmp.toggleRow(rows[0], false);
    expect(cmp.selectedRows.size).toBe(1);
    expect(cmp.isSelected(rows[1])).toBe(true);
  });

  it('builds a quoted CSV with BOM and CRLF for export', () => {
    const cmp = setup({ exportable: true, storageKey: 'test-list' });
    const csv = cmp.buildCsv();
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('"نام","توضیح"');
    expect(csv).toContain('"توضیح طولانی اول"');
    expect(csv).toContain('\r\n');
  });

  it('saves, applies and deletes named views', () => {
    const cmp = setup({ storageKey: 'test-list' });
    cmp.hideColumn('desc');
    cmp.newViewName = 'نمای باریک';
    cmp.saveView();
    expect(cmp.savedViews.length).toBe(1);
    cmp.showColumn('desc');
    cmp.applyView(cmp.savedViews[0]);
    expect(cmp.hiddenColumns.has('desc')).toBe(true);
    cmp.deleteView('نمای باریک');
    expect(cmp.savedViews.length).toBe(0);
  });

  it('moves columns and cycles widths with persistence', () => {
    const cmp = setup({ storageKey: 'test-list' });
    cmp.moveColumn('desc', -1);
    expect(cmp.visibleColumns.map(c => c.columnDef)).toEqual(['desc', 'name']);
    cmp.cycleWidth('name');
    expect(cmp.columnWidth('name')).toBe(90);
  });

  it('opens the row detail drawer with column values (row 31)', () => {
    const cmp = setup({ rowDetailEnabled: true });
    const row = cmp.data[0];
    cmp.openRowDetail(row);
    expect(cmp.detailRow).toBe(row);
    expect(cmp.detailValue(cmp.columns[0], row)).toBe('الف');
    expect(cmp.displayedColumns).toContain('__detail');
    fixture.detectChanges();
    expect(host.querySelector('.detail-drawer')).not.toBeNull();
    expect(host.querySelector('.detail-drawer')?.textContent).toContain('الف');
    cmp.closeRowDetail();
    expect(cmp.detailRow).toBeNull();
  });

  it('renders the empty-state action button and emits on click', () => {
    const cmp = setup({ emptyActionLabel: 'افزودن' }, []);
    const emitted = { count: 0 };
    cmp.emptyAction.subscribe(() => { emitted.count++; });
    const button = host.querySelector('.empty-state-action');
    expect(button?.textContent).toContain('افزودن');
    (button as HTMLButtonElement).click();
    expect(emitted.count).toBe(1);
  });
});
