import { ChangeDetectionStrategy, Component, ElementRef, EventEmitter, HostListener, Input, OnChanges, Output, SimpleChanges, TemplateRef, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatPaginatorIntl } from '@angular/material/paginator';
import { PersianPaginatorIntl } from '../../service/persian-paginator-intl';
import { FaIconComponent } from '../../../ui/icon/icon.component';

/**
 * A table row. The list is generic over the features' models; callers pass their own
 * typed model (BookModel/PersonModel/BookLoanModel) to the accessor callbacks below.
 *
 * The accessor members are declared with *method* syntax rather than property syntax
 * (`cell(element: T): string` instead of `cell: (element: T) => string`) on purpose:
 * TypeScript compares method parameters bivariantly even under `strictFunctionTypes`, so a
 * caller's `cell: (element: BookModel) => string` remains assignable to `TableColumn`. With
 * property syntax the parameter would have to be contravariant, and no concrete model is
 * assignable to this generic row type — the field would collapse back to `any`.
 */
export type TableRow = unknown;

export interface TableColumn<T = TableRow> {
  columnDef: string; // نام پراپرتی در آبجکت داده
  header: string;    // متنی که در هدر نمایش داده می‌شود
  cell(element: T): string; // تابعی برای نمایش محتوای سلول
  badgeClass?(element: T): string; // CSS classes only; cell content is always text
  cellClass?(element: T): string; // برای کلاس‌دهی خاص به سلول‌ها (مثلا برای badge)
  tooltip?(element: T): string; // متن tooltip سلول؛ اگر نباشد سلول tooltip ندارد
  isSticky?: boolean; // برای ستون‌های چسبان (sticky)
  isStickyEnd?: boolean; // برای ستون‌های چسبان در انتها (مانند عملیات)
  sortKey?: string; // نام فیلد سرور برای مرتب‌سازی؛ بدون آن هدر دکمهٔ مرتب‌سازی ندارد (ردیف‌های ۳۱ و ۱۱۹)
  width?: number; // عرض آغازین ستون (پیکسل)؛ از پنل ستون‌ها قابل تغییر و ذخیره است
  truncate?: boolean; // نمایش کوتاه‌شده با tooltip متن کامل در سلول
  numeric?: boolean; // تراز پایان + ارقام هم‌عرض جدولی برای مقادیر عددی (ردیف ۱۱۹)
  isImageColumn?: boolean; // برای شناسایی ستون تصویر
  imageSrc?(element: T): string | null; // برای دریافت منبع تصویر
  defaultImage?: string; // مسیر تصویر پیش‌فرض
}

export interface ActionButtonConfig<T = TableRow> {
  icon: string;
  tooltip: string;
  actionId: string; // برای شناسایی دکمه کلیک شده
  color?: 'primary' | 'accent' | 'warn'; // رنگ دکمه متریال
  disabled?(element: T): boolean;
  condition?(element: T): boolean; // شرط نمایش دکمه
  onClick?(element: T, event: MouseEvent): void; // تابعی برای کلیک روی دکمه
}

/** Payload of {@link ListComponent.actionClicked}. */
export interface TableActionEvent {
  actionId: string;
  element: TableRow;
}

@Component({
  selector: 'app-list',
  imports: [FaIconComponent, 
    CommonModule,
    FormsModule,
    RouterLink,
    MatTableModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    MatButtonModule,
    MatTooltipModule],
  providers: [{ provide: MatPaginatorIntl, useClass: PersianPaginatorIntl }],
  templateUrl: './list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './list.component.css'
})
export class ListComponent implements OnChanges {
  @Input() tableTitle?: string;
  @Input() columns: TableColumn[] = [];
  @Input() data: TableRow[] = [];
  @Input() pageSizeOptions: number[] = [5, 10, 25, 100];
  @Input() showPaginator = false;
  @Input() actionsTemplate: TemplateRef<unknown> | null = null;

  @Input() isLoading = false; // برای نمایش حالت بارگذاری (اسکلتون)
  @Input() totalItems = 0;
  @Input() currentPage = 0; // صفحه فعلی (0-indexed)
  @Input() pageSize = 10; // آیتم در هر صفحه
  /** Number of placeholder rows rendered while loading. */
  @Input() skeletonRows = 5;
  /** Material icon shown by the empty state. */
  @Input() emptyIcon = 'inbox';
  /** Main line of the empty state. */
  @Input() emptyMessage = 'داده‌ای برای نمایش وجود ندارد.';
  /** Secondary line of the empty state, explaining what to do next. */
  @Input() emptyHint: string | null = null;
  @Output() pageChanged = new EventEmitter<PageEvent>();
  /** Persist column visibility/order/widths under this key (rows 31, 119). Empty disables the column panel. */
  @Input() storageKey = '';
  /** Show a selection checkbox column; accumulated selection is emitted as rows (row 31). */
  @Input() selectable = false;
  /** Row 31: show a per-row «جزئیات» button opening the detail drawer. */
  @Input() rowDetailEnabled = false;
  /** Show the CSV export button for the current page rows (row 31). */
  @Input() exportable = false;
  @Input() density: 'comfortable' | 'compact' = 'comfortable';
  /** Label of the action button inside the empty state (row 30). */
  @Input() emptyActionLabel = '';
  /** Route for the empty-state action; when null the button emits `emptyAction`. */
  @Input() emptyActionRoute: string | string[] | null = null;
  @Output() sortChange = new EventEmitter<{ columnDef: string; sortKey: string; direction: 'asc' | 'desc' | '' }>();
  @Output() selectionChange = new EventEmitter<TableRow[]>();
  @Output() emptyAction = new EventEmitter<void>();

  private readonly host = inject(ElementRef<HTMLElement>);
  private loadedStorageKey = '';
  hiddenColumns = new Set<string>();
  columnOrder: string[] = [];
  columnWidths: Record<string, number> = {};
  readonly selectedRows = new Set<TableRow>();
  sortState: { columnDef: string; direction: 'asc' | 'desc' } | null = null;
  densityState: 'comfortable' | 'compact' = 'comfortable';
  showColumnPanel = false;
  newViewName = '';
  savedViews: { name: string; hidden: string[]; order: string[]; widths: Record<string, number> }[] = [];
  focusedRowIndex = 0;

  @Output() actionClicked = new EventEmitter<TableActionEvent>();
  dataSource!: MatTableDataSource<TableRow>;
  displayedColumns: string[] = [];

  /** Row 31: row shown in the detail drawer, or null when closed. */
  detailRow: TableRow | null = null;



  /**
   * Placeholder rows used by the loading skeleton. A real (typed) array rather than a
   * magic `*ngFor` count so the template stays strict-template clean.
   */
  get skeletonRowList(): number[] {
    return Array.from({ length: Math.max(1, this.skeletonRows) }, (_value, index) => index);
  }

  /** True while the first page is loading, i.e. when the skeleton should replace the table. */
  get showSkeleton(): boolean {
    return this.isLoading && (this.dataSource?.data?.length ?? 0) === 0;
  }

  /** True when the request finished and there is genuinely nothing to show. */
  get showEmptyState(): boolean {
    return !this.isLoading && (this.dataSource?.data?.length ?? 0) === 0;
  }

  // The table is built in ngOnChanges (not ngOnInit) so that changing `data`, `columns` or
  // `actionsTemplate` re-renders the table instead of requiring a fresh component.
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['storageKey'] && this.storageKey !== this.loadedStorageKey) {
      this.loadPersistedState();
    }
    if (changes['density']) {
      this.densityState = this.density;
    }
    if (changes['data'] || changes['columns'] || changes['actionsTemplate'] || changes['selectable'] || changes['storageKey'] || changes['rowDetailEnabled']) {
      this.setupTable();
    }
  }

  setupTable(): void {
    this.displayedColumns = [
      ...(this.selectable ? ['select'] : []),
      ...this.visibleColumns.map(c => c.columnDef),
      ...(this.rowDetailEnabled ? ['__detail'] : []),
      ...(this.actionsTemplate ? ['actions'] : []),
    ];
    this.focusedRowIndex = 0;
    this.dataSource = new MatTableDataSource(this.data);
  }

  private orderedColumns(): TableColumn[] {
    if (!this.columnOrder.length) return this.columns;
    const byDef = new Map(this.columns.map(c => [c.columnDef, c]));
    const mapped = this.columnOrder.map(def => byDef.get(def)).filter((c): c is TableColumn => !!c);
    const rest = this.columns.filter(c => !this.columnOrder.includes(c.columnDef));
    return [...mapped, ...rest];
  }

  get visibleColumns(): TableColumn[] {
    return this.orderedColumns().filter(c => !this.hiddenColumns.has(c.columnDef));
  }

  get hiddenColumnsList(): string[] {
    return this.columns.filter(c => this.hiddenColumns.has(c.columnDef)).map(c => c.columnDef);
  }

  headerFor(def: string): string {
    return this.columns.find(c => c.columnDef === def)?.header ?? def;
  }

  columnWidth(def: string): number | null {
    return this.columnWidths[def] ?? this.columns.find(c => c.columnDef === def)?.width ?? null;
  }

  widthLabel(def: string): string {
    const width = this.columnWidth(def);
    return width == null ? 'خودکار' : width <= 100 ? 'کم' : width <= 170 ? 'متوسط' : 'زیاد';
  }

  cycleWidth(def: string): void {
    const current = this.columnWidth(def);
    const next = current == null ? 90 : current <= 100 ? 150 : current <= 170 ? 220 : null;
    if (next == null) delete this.columnWidths[def]; else this.columnWidths[def] = next;
    this.persistState();
    this.setupTable();
  }

  hideColumn(def: string): void {
    this.hiddenColumns.add(def);
    this.persistState();
    this.setupTable();
  }

  showColumn(def: string): void {
    this.hiddenColumns.delete(def);
    this.persistState();
    this.setupTable();
  }

  moveColumn(def: string, delta: number): void {
    const order = this.orderedColumns().map(c => c.columnDef);
    const index = order.indexOf(def);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= order.length) return;
    [order[index], order[target]] = [order[target], order[index]];
    this.columnOrder = order;
    this.persistState();
    this.setupTable();
  }

  private persistState(): void {
    if (!this.storageKey) return;
    try {
      localStorage.setItem(`library.list.${this.storageKey}`, JSON.stringify({
        hidden: [...this.hiddenColumns], order: this.columnOrder, widths: this.columnWidths,
      }));
    } catch { /* storage may be blocked; the layout simply does not persist */ }
  }

  private loadPersistedState(): void {
    this.hiddenColumns = new Set();
    this.columnOrder = [];
    this.columnWidths = {};
    this.loadedStorageKey = this.storageKey;
    this.loadViews();
    if (!this.storageKey) return;
    try {
      const raw = localStorage.getItem(`library.list.${this.storageKey}`);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { hidden?: unknown; order?: unknown; widths?: unknown };
      if (Array.isArray(parsed.hidden)) this.hiddenColumns = new Set(parsed.hidden.filter((v): v is string => typeof v === 'string'));
      if (Array.isArray(parsed.order)) this.columnOrder = parsed.order.filter((v): v is string => typeof v === 'string');
      if (parsed.widths && typeof parsed.widths === 'object') this.columnWidths = parsed.widths as Record<string, number>;
    } catch { /* corrupted state is ignored and rebuilt from column config */ }
  }

  private loadViews(): void {
    this.savedViews = [];
    if (!this.storageKey) return;
    try {
      const parsed = JSON.parse(localStorage.getItem(`library.list.${this.storageKey}.views`) ?? '[]') as unknown;
      if (Array.isArray(parsed)) {
        this.savedViews = parsed.filter((v): v is { name: string; hidden: string[]; order: string[]; widths: Record<string, number> } =>
          !!v && typeof v === 'object' && typeof (v as { name?: unknown }).name === 'string');
      }
    } catch { /* ignore corrupted views */ }
  }

  private persistViews(): void {
    if (!this.storageKey) return;
    try { localStorage.setItem(`library.list.${this.storageKey}.views`, JSON.stringify(this.savedViews)); } catch { /* ignore */ }
  }

  saveView(): void {
    const name = this.newViewName.trim();
    if (!name || !this.storageKey) return;
    this.savedViews = [
      ...this.savedViews.filter(v => v.name !== name),
      { name, hidden: [...this.hiddenColumns], order: [...this.columnOrder], widths: { ...this.columnWidths } },
    ];
    this.persistViews();
    this.newViewName = '';
  }

  applyView(view: { name: string; hidden: string[]; order: string[]; widths: Record<string, number> }): void {
    this.hiddenColumns = new Set(view.hidden ?? []);
    this.columnOrder = [...(view.order ?? [])];
    this.columnWidths = { ...(view.widths ?? {}) };
    this.persistState();
    this.setupTable();
  }

  deleteView(name: string): void {
    this.savedViews = this.savedViews.filter(v => v.name !== name);
    this.persistViews();
  }

  cycleSort(column: TableColumn): void {
    const sortKey = column.sortKey;
    if (!sortKey) return;
    if (!this.sortState || this.sortState.columnDef !== column.columnDef) {
      this.sortState = { columnDef: column.columnDef, direction: 'asc' };
    } else if (this.sortState.direction === 'asc') {
      this.sortState.direction = 'desc';
    } else {
      this.sortState = null;
    }
    this.sortChange.emit({ columnDef: column.columnDef, sortKey, direction: this.sortState?.direction ?? '' });
  }

  sortAria(column: TableColumn): 'ascending' | 'descending' | 'none' | null {
    if (!column.sortKey) return null;
    if (this.sortState?.columnDef === column.columnDef) return this.sortState.direction === 'asc' ? 'ascending' : 'descending';
    return 'none';
  }

  sortGlyph(column: TableColumn): string {
    if (this.sortState?.columnDef !== column.columnDef) return '↕';
    return this.sortState.direction === 'asc' ? '↑' : '↓';
  }

  isSelected(row: TableRow): boolean {
    return this.selectedRows.has(row);
  }

  allSelected(): boolean {
    const rows = this.dataSource?.data ?? [];
    return rows.length > 0 && rows.every(row => this.selectedRows.has(row));
  }

  someSelected(): boolean {
    const rows = this.dataSource?.data ?? [];
    return rows.some(row => this.selectedRows.has(row)) && !this.allSelected();
  }

  toggleRow(row: TableRow, checked: boolean): void {
    if (checked) this.selectedRows.add(row); else this.selectedRows.delete(row);
    this.selectionChange.emit([...this.selectedRows]);
  }

  toggleAll(checked: boolean): void {
    for (const row of this.dataSource?.data ?? []) {
      if (checked) this.selectedRows.add(row); else this.selectedRows.delete(row);
    }
    this.selectionChange.emit([...this.selectedRows]);
  }

  toggleDensity(): void {
    this.densityState = this.densityState === 'compact' ? 'comfortable' : 'compact';
  }

  buildCsv(): string {
    const escape = (value: string): string => `"${value.replace(/"/g, '""')}"`;
    const cols = this.visibleColumns;
    const lines = [cols.map(c => escape(c.header)).join(',')];
    for (const row of this.dataSource?.data ?? []) {
      lines.push(cols.map(c => escape(c.isImageColumn ? '' : String(c.cell(row) ?? ''))).join(','));
    }
    return '\uFEFF' + lines.join('\r\n');
  }

  exportCsv(): void {
    const blob = new Blob([this.buildCsv()], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${this.storageKey || 'table'}.csv`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  /** Row 31: open the detail drawer for a row. */
  openRowDetail(row: TableRow): void {
    this.detailRow = row;
    setTimeout(() => { const btn = (this.host.nativeElement as HTMLElement).querySelector('.drawer-close'); if (btn instanceof HTMLElement) btn.focus(); }, 0);
  }

  closeRowDetail(): void {
    this.detailRow = null;
  }

  @HostListener('document:keydown.escape')
  onDrawerEscape(): void {
    if (this.detailRow) this.closeRowDetail();
  }

  /** Drawer cell text: column formatter when available, else the raw value. */
  detailValue(column: TableColumn, row: TableRow): string {
    if (column.isImageColumn) return 'تصویر';
    if (column.cell) {
      const value = column.cell(row);
      return value == null || value === '' ? '—' : String(value);
    }
    const raw = (row as Record<string, unknown>)[column.columnDef];
    if (raw == null || raw === '') return '—';
    if (typeof raw === 'object') return JSON.stringify(raw);
    return String(raw);
  }

  onRowKeydown(event: KeyboardEvent, index: number): void {
    const rows = this.host.nativeElement.querySelectorAll('.data-row');
    if (!rows.length) return;
    let target: number | null = null;
    if (event.key === 'ArrowDown') target = Math.min(rows.length - 1, index + 1);
    else if (event.key === 'ArrowUp') target = Math.max(0, index - 1);
    else if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = rows.length - 1;
    if (target == null) return;
    event.preventDefault();
    this.focusedRowIndex = target;
    (rows[target] as HTMLElement).focus();
  }

  // Rows are already paged by the server. Do not attach MatPaginator to the
  // data source: it would slice the current page a second time and rewrite length.

  onActionClick(actionId: string, element: TableRow, event: MouseEvent): void {
    event.stopPropagation(); // جلوگیری از تریگر شدن رویداد کلیک روی سطر
    this.actionClicked.emit({ actionId, element });
  }

  // برای استایل‌دهی خاص به سلول بر اساس وضعیت
  getCellClass(column: TableColumn, element: TableRow): string {
    return column.cellClass ? column.cellClass(element) : '';
  }

  // tooltip سفارشی ستون (مثلاً تاریخ آخرین تمدید)؛ بدون تعریف، سلول tooltip ندارد.
  getCellTooltip(column: TableColumn, element: TableRow): string {
    return column.tooltip ? column.tooltip(element) : '';
  }

  isButtonVisible(button: ActionButtonConfig, element: TableRow): boolean {
    if (button.condition) {
      return button.condition(element);
    }
    return true; // Default to visible
  }

  handleImageError(event: Event, defaultImage: string | undefined): void {
    const element = event.target as HTMLImageElement;
    if (element) {
      element.src = defaultImage || 'assets/images/placeholder.png';
    }
  }

  isButtonDisabled(button: ActionButtonConfig, element: TableRow): boolean {
    if (button.disabled) {
      return button.disabled(element);
    }
    return false; // Default to enabled
  }

  onPageChange(event: PageEvent): void {
    this.pageChanged.emit(event);
  }

  getImageUrl(element: TableRow, column: TableColumn): string {
    const rawSrc = column.imageSrc?.(element);
    if (!rawSrc) return column.defaultImage || 'assets/images/placeholder.png';
    // Angular's URL sanitizer remains in control; never mark API values as trusted.
    if (/^(https?:|blob:|data:image\/|\/|\.\/|\.\.\/)/i.test(rawSrc)) return rawSrc;
    return `data:image/jpeg;base64,${rawSrc}`;
  }
}
