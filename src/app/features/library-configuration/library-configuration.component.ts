import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { ConfirmationService } from '../../shared/service/confirmation.service';
import { DateInputComponent } from '../../shared/component/date-input/date-input.component';

interface Branch { id: number; code: string; name: string; address: string | null; hours: string | null; active: boolean; }
interface Location { id: number; code: string; section: string | null; shelf: string | null; rowLabel: string | null; columnLabel: string | null; }
interface Holiday { id: number; date: string; name: string | null; recurring: boolean | null; }

@Component({
  selector: 'app-library-configuration', imports: [FormsModule, DateInputComponent], changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './library-configuration.component.html', styleUrl: '../admin/admin-page.css',
})
export class LibraryConfigurationComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly destroy = inject(DestroyRef);
  private readonly confirm = inject(ConfirmationService);
  private readonly url = `${environment.apiUrl}/admin`;
  private locationsRequest?: Subscription;
  branches: Branch[] = []; locations: Location[] = []; holidays: Holiday[] = [];
  selectedBranch: Branch | null = null;
  branchesLoading = false; locationsLoading = false; holidaysLoading = false; saving = false;
  branchesError = ''; locationsError = ''; holidaysError = ''; operationError = ''; message = '';
  branch = { code: '', name: '', address: '', hours: '' };
  location = { code: '', section: '', shelf: '', rowLabel: '', columnLabel: '' };
  holiday = { date: null as string | null, name: '', recurring: false };

  ngOnInit(): void { this.loadBranches(); this.loadHolidays(); }
  loadBranches(): void {
    if (this.branchesLoading) return;
    this.branchesLoading = true; this.branchesError = '';
    this.http.get<Branch[]>(`${this.url}/branches`).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: value => { this.branches = value; this.branchesLoading = false; },
      error: error => { this.branchesError = apiErrorMessage(error, 'فهرست شعب دریافت نشد.'); this.branchesLoading = false; },
    });
  }
  chooseBranch(branch: Branch): void {
    if (this.saving) return;
    this.selectedBranch = branch; this.loadLocations(branch);
  }
  loadLocations(branch: Branch): void {
    this.locationsRequest?.unsubscribe(); this.locations = []; this.locationsError = ''; this.locationsLoading = true;
    this.locationsRequest = this.http.get<Location[]>(`${this.url}/branches/${branch.id}/locations`).pipe(takeUntilDestroyed(this.destroy)).subscribe({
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
    this.http.post<Branch>(`${this.url}/branches`, { code: code.trim(), name: name.trim(), address: address.trim() || null, hours: hours.trim() || null, active: true }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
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
    this.http.post<Location>(`${this.url}/branches/${branch.id}/locations`, { code: code.trim(), section: section.trim() || null, shelf: shelf.trim() || null, rowLabel: rowLabel.trim() || null, columnLabel: columnLabel.trim() || null }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => { this.saving = false; this.location = { code: '', section: '', shelf: '', rowLabel: '', columnLabel: '' }; this.message = 'مکان ثبت شد.'; this.loadLocations(branch); },
      error: error => { this.saving = false; this.operationError = `${apiErrorMessage(error, 'ثبت مکان ممکن نشد.')} پیش از تکرار مکان‌ها را بازخوانی کنید.`; },
    });
  }
  createHoliday(): void {
    if (this.saving) return;
    const { date, name, recurring } = this.holiday;
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || name.length > 200) { this.operationError = 'تاریخ و نام معتبر وارد کنید.'; return; }
    this.saving = true; this.operationError = ''; this.message = '';
    this.http.post<Holiday>(`${this.url}/holidays`, { date, name: name.trim() || null, recurring }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => { this.saving = false; this.holiday = { date: null, name: '', recurring: false }; this.message = 'تعطیلی ثبت شد.'; this.loadHolidays(); },
      error: error => { this.saving = false; this.operationError = `${apiErrorMessage(error, 'ثبت تعطیلی ممکن نشد.')} پیش از تکرار فهرست را بازخوانی کنید.`; },
    });
  }
  async deleteHoliday(holiday: Holiday): Promise<void> {
    if (this.saving) return;
    this.saving = true; this.operationError = ''; this.message = '';
    const accepted = await this.confirm.confirm({ title: 'حذف تعطیلی', message: `تعطیلی ${holiday.date} حذف شود؟`, confirmLabel: 'حذف' });
    if (!accepted || this.destroy.destroyed) { this.saving = false; return; }
    this.http.delete<void>(`${this.url}/holidays/${holiday.id}`).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => { this.saving = false; this.message = 'تعطیلی حذف شد.'; this.loadHolidays(); },
      error: error => { this.saving = false; this.operationError = `${apiErrorMessage(error, 'حذف تعطیلی ممکن نشد.')} پیش از تکرار فهرست را بازخوانی کنید.`; },
    });
  }
}
