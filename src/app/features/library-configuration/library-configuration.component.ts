import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { parseIsoDate } from '../../core/util/date.util';
import { ConfirmationService } from '../../shared/service/confirmation.service';
import { LibraryBranchService } from '../../core/service/library-branch.service';
import { LibraryBranch, ShelfLocation } from '../../core/model/library-branch.model';
import { DateInputComponent } from '../../shared/component/date-input/date-input.component';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { EmptyStateComponent } from '../../shared/component/empty-state/empty-state.component';
import { LoadingStateComponent } from '../../shared/component/loading-state/loading-state.component';
import { ButtonComponent } from '../../ui/button/button.component';
import { CheckboxComponent } from '../../ui/checkbox/checkbox.component';

export interface HolidayCalendarCell {
  dateKey: string;
  day: number;
  inMonth: boolean;
  holidayName: string | null;
}

const pad2 = (value: number): string => String(value).padStart(2, '0');

/**
 * Rows 74/188: one month grid (Saturday-first weeks, 6×7) for the holidays
 * calendar. Exact-date holidays always mark their cell; recurring holidays
 * mark the same month/day in every year (display only — the server currently
 * applies exact dates when computing due dates).
 */
export function buildHolidayMonth(
  year: number,
  monthIndex: number,
  holidays: readonly { date: string; name: string | null; recurring?: boolean | null }[],
): HolidayCalendarCell[] {
  const byDate = new Map<string, string>();
  const recurringByMonthDay = new Map<string, string>();
  for (const holiday of holidays) {
    const name = holiday.name || 'تعطیل';
    byDate.set(holiday.date, name);
    if (holiday.recurring) recurringByMonthDay.set(holiday.date.slice(5), name);
  }
  const first = new Date(Date.UTC(year, monthIndex, 1));
  const leading = (first.getUTCDay() + 1) % 7; // Saturday-first offset
  const start = new Date(Date.UTC(year, monthIndex, 1 - leading));
  const cells: HolidayCalendarCell[] = [];
  for (let i = 0; i < 42; i += 1) {
    const day = new Date(start.getTime() + i * 86_400_000);
    const y = day.getUTCFullYear();
    const m = day.getUTCMonth();
    const d = day.getUTCDate();
    const dateKey = `${y}-${pad2(m + 1)}-${pad2(d)}`;
    cells.push({
      dateKey,
      day: d,
      inMonth: y === year && m === monthIndex,
      holidayName: byDate.get(dateKey) ?? recurringByMonthDay.get(dateKey.slice(5)) ?? null,
    });
  }
  return cells;
}

type Branch = LibraryBranch;
type Location = ShelfLocation;
interface Holiday { id: number; date: string; name: string | null; recurring: boolean | null; }

@Component({
  selector: 'app-library-configuration', imports: [FormsModule, DateInputComponent, InlineAlertComponent, EmptyStateComponent, LoadingStateComponent, ButtonComponent, CheckboxComponent], changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './library-configuration.component.html', styleUrl: '../admin/admin-page.css',
})
export class LibraryConfigurationComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly destroy = inject(DestroyRef);
  private readonly confirm = inject(ConfirmationService);
  private readonly url = `${environment.apiUrl}/admin`;
  private readonly branchService = inject(LibraryBranchService);
  private locationsRequest?: Subscription;
  branches: Branch[] = []; locations: Location[] = []; holidays: Holiday[] = [];
  selectedBranch: Branch | null = null;
  branchesLoading = false; locationsLoading = false; holidaysLoading = false; saving = false;
  branchesError = ''; locationsError = ''; holidaysError = ''; operationError = ''; message = '';
  branch = { code: '', name: '', address: '', hours: '' };
  location = { code: '', section: '', shelf: '', rowLabel: '', columnLabel: '' };
  holiday = { date: null as string | null, name: '', recurring: false };
  /** Row 188: month shown in the holidays calendar (Gregorian, Saturday-first). */
  calendarYear = new Date().getFullYear();
  calendarMonth = new Date().getMonth();

  get calendarCells(): HolidayCalendarCell[] {
    return buildHolidayMonth(this.calendarYear, this.calendarMonth, this.holidays);
  }

  get calendarWeeks(): HolidayCalendarCell[][] {
    const cells = this.calendarCells;
    const weeks: HolidayCalendarCell[][] = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    return weeks;
  }

  get calendarLabel(): string {
    return new Date(Date.UTC(this.calendarYear, this.calendarMonth, 1))
      .toLocaleDateString('fa-IR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  }

  shiftCalendarMonth(delta: number): void {
    const next = new Date(Date.UTC(this.calendarYear, this.calendarMonth + delta, 1));
    this.calendarYear = next.getUTCFullYear();
    this.calendarMonth = next.getUTCMonth();
  }

  ngOnInit(): void { this.loadBranches(); this.loadHolidays(); }
  loadBranches(): void {
    if (this.branchesLoading) return;
    this.branchesLoading = true; this.branchesError = '';
    this.branchService.list().pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: value => { this.branches = value.map(b => ({ ...b, active: b.active ?? true })); this.branchesLoading = false; },
      error: error => { this.branchesError = apiErrorMessage(error, 'فهرست شعب دریافت نشد.'); this.branchesLoading = false; },
    });
  }
  chooseBranch(branch: Branch): void {
    if (this.saving) return;
    this.selectedBranch = branch; this.loadLocations(branch);
  }
  loadLocations(branch: Branch): void {
    this.locationsRequest?.unsubscribe(); this.locations = []; this.locationsError = ''; this.locationsLoading = true;
    this.locationsRequest = this.branchService.locations(branch.id).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: value => { this.locations = value; this.locationsLoading = false; },
      error: error => { this.locationsError = apiErrorMessage(error, 'فهرست مکان‌ها دریافت نشد.'); this.locationsLoading = false; },
    });
  }
  loadHolidays(): void {
    if (this.holidaysLoading) return;
    this.holidaysLoading = true; this.holidaysError = '';
    this.http.get<Holiday[]>(`${this.url}/holidays`).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: value => { this.holidays = [...value].sort((a, b) => a.date.localeCompare(b.date)); this.holidaysLoading = false; },
      error: error => { this.holidaysError = apiErrorMessage(error, 'فهرست تعطیلات دریافت نشد.'); this.holidaysLoading = false; },
    });
  }
  createBranch(): void {
    if (this.saving) return;
    const { code, name, address, hours } = this.branch;
    if (!code.trim() || code.trim().length > 120 || !name.trim() || name.trim().length > 200 || address.length > 500 || hours.length > 200) {
      this.operationError = 'کد و نام شعبه و طول مجاز اطلاعات را بررسی کنید.'; return;
    }
    this.saving = true; this.operationError = ''; this.message = '';
    this.branchService.create({ code: code.trim(), name: name.trim(), address: address.trim() || null, hours: hours.trim() || null }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => { this.saving = false; this.branch = { code: '', name: '', address: '', hours: '' }; this.message = 'شعبه ثبت شد.'; this.loadBranches(); },
      error: error => { this.saving = false; this.operationError = `${apiErrorMessage(error, 'ثبت شعبه ممکن نشد.')} قبل از تکرار فهرست شعب را بازخوانی کنید.`; },
    });
  }
  createLocation(): void {
    const branch = this.selectedBranch;
    if (!branch || this.saving) return;
    const { code, section, shelf, rowLabel, columnLabel } = this.location;
    if (!code.trim() || code.trim().length > 120 || section.length > 120 || shelf.length > 120 || rowLabel.length > 40 || columnLabel.length > 40) {
      this.operationError = 'کد و طول اطلاعات مکان را بررسی کنید.'; return;
    }
    this.saving = true; this.operationError = ''; this.message = '';
    this.branchService.createLocation(branch.id, { code: code.trim(), section: section.trim() || null, shelf: shelf.trim() || null, rowLabel: rowLabel.trim() || null, columnLabel: columnLabel.trim() || null }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => { this.saving = false; this.location = { code: '', section: '', shelf: '', rowLabel: '', columnLabel: '' }; this.message = 'مکان ثبت شد.'; this.loadLocations(branch); },
      error: error => { this.saving = false; this.operationError = `${apiErrorMessage(error, 'ثبت مکان ممکن نشد.')} پیش از تکرار مکان‌ها را بازخوانی کنید.`; },
    });
  }
  createHoliday(): void {
    if (this.saving) return;
    const { date, name, recurring } = this.holiday;
    if (!date || !parseIsoDate(date) || name.length > 200) { this.operationError = 'تاریخ و نام معتبر وارد کنید.'; return; }
    this.saving = true; this.operationError = ''; this.message = '';
    this.http.post<Holiday>(`${this.url}/holidays`, { date, name: name.trim() || null, recurring }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => { this.saving = false; this.holiday = { date: null, name: '', recurring: false }; this.message = 'تعطیلی ثبت شد.'; this.loadHolidays(); },
      error: error => { this.saving = false; this.operationError = `${apiErrorMessage(error, 'ثبت تعطیلی ممکن نشد.')} پیش از تکرار فهرست را بازخوانی کنید.`; },
    });
  }
  async deleteHoliday(holiday: Holiday): Promise<void> {
    if (this.saving) return;
    this.saving = true; this.operationError = ''; this.message = '';
    let accepted = false;
    try {
      accepted = await this.confirm.confirm({
        title: 'حذف تعطیلی',
        message: `تعطیلی ${holiday.date} حذف شود؟`,
        confirmLabel: 'حذف',
      });
    } catch (error) {
      this.saving = false;
      this.operationError = apiErrorMessage(error, 'نمایش تأیید حذف ممکن نشد.');
      return;
    }
    if (!accepted || this.destroy.destroyed) { this.saving = false; return; }
    this.http.delete<void>(`${this.url}/holidays/${holiday.id}`).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => { this.saving = false; this.message = 'تعطیلی حذف شد.'; this.loadHolidays(); },
      error: error => { this.saving = false; this.operationError = `${apiErrorMessage(error, 'حذف تعطیلی ممکن نشد.')} پیش از تکرار فهرست را بازخوانی کنید.`; },
    });
  }
}
