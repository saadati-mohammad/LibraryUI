import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { parseIsoDate } from '../../core/util/date.util';
import { AuthService } from '../../core/service/auth.service';
import { MemberAccountService } from '../../core/service/member-account.service';
import { MemberFine, MemberLoan, MemberProfile, MemberReservation } from '../../core/model/public-catalog.model';
import { NotificationPreferenceService, NotificationPreferences } from '../../core/service/notification-preference.service';
import { ConfirmationService } from '../../shared/service/confirmation.service';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { EmptyStateComponent } from '../../shared/component/empty-state/empty-state.component';
import { PaginationComponent } from '../../shared/component/pagination/pagination.component';
import { LoadingStateComponent } from '../../shared/component/loading-state/loading-state.component';
import { CheckboxComponent } from '../../ui/checkbox/checkbox.component';
import { TabItem, TabsComponent } from '../../shared/component/tabs/tabs.component';

@Component({
  selector: 'app-member-account',
  imports: [FormsModule, RouterLink, InlineAlertComponent, EmptyStateComponent, PaginationComponent, LoadingStateComponent, CheckboxComponent, TabsComponent],
  templateUrl: './member-account.component.html',
  styleUrl: './member-account.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})

export class MemberAccountComponent implements OnInit {
  private reservationsRequest?: Subscription;

  private readonly destroy = inject(DestroyRef);
  private readonly confirm = inject(ConfirmationService);
  private readonly service = inject(MemberAccountService);
  private readonly notificationPreferenceService = inject(NotificationPreferenceService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly activeAccountTab = signal('loans');
  readonly accountTabs: TabItem[] = [
    { id: 'loans', label: 'امانت‌ها' },
    { id: 'reservations', label: 'رزروها' },
    { id: 'fines', label: 'جریمه‌ها' },
    { id: 'preferences', label: 'ترجیحات اعلان' },
  ];
  selectAccountTab(tab: string): void {
    if (this.accountTabs.some(item => item.id === tab)) this.activeAccountTab.set(tab);
  }

  readonly reservationsLoading = signal(false);
  readonly reservationsError = signal<string | null>(null);
  readonly reservationBusy = signal(false);
  readonly renewingId = signal<number | null>(null);
  readonly profile = signal<MemberProfile | null>(null);
  readonly loans = signal<MemberLoan[]>([]);
  readonly reservations = signal<MemberReservation[]>([]);
  readonly reservationPage = signal(0);
  readonly reservationPageSize = 10;
  readonly fines = signal<MemberFine[]>([]);
  readonly finePage = signal(0);
  readonly finePageSize = 10;
  readonly finesLoading = signal(false);
  readonly finesError = signal<string | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly loanPage = signal(0);
  readonly loanRequestPage = signal(0);
  readonly loanPages = signal(0);
  readonly loanTotal = signal(0);
  readonly loanError = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly message = signal<string | null>(null);

  phoneDraft = '';
  notificationPreferences: NotificationPreferences = {
    emailEnabled: true,
    smsEnabled: false,
    pushEnabled: false,
    quietHoursStart: null,
    quietHoursEnd: null,
  };
  preferencesLoading = false;
  preferencesSaving = false;
  preferencesError = '';
  preferencesMessage = '';

  ngOnInit(): void {
    this.service.profile()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: value => {
          this.profile.set(value);
          this.phoneDraft = value.phone ?? '';
        },
        error: () => this.error.set('اطلاعات حساب دریافت نشد.'),
      });

    this.loadLoans(0);
    this.loadReservations();
    this.loadFines();
    this.loadNotificationPreferences();

    const bookId = Number(this.route.snapshot.queryParamMap.get('reserve'));
    if (Number.isSafeInteger(bookId) && bookId > 0) {
      this.reserve(bookId);
      void this.router.navigate(['/account'], { replaceUrl: true });
    }
  }

  loadLoans(page: number): void {
    if (this.loading()) return;
    if (!Number.isInteger(page) || page < 0 || (this.loanPages() > 0 && page >= this.loanPages())) return;

    this.loading.set(true);
    this.loanRequestPage.set(page);
    this.loanError.set(null);

    this.service.loans(page)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: value => {
          this.loans.set(value.content);
          this.loanPage.set(value.number);
          this.loanPages.set(value.totalPages);
          this.loanTotal.set(value.totalElements);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.loanError.set('فهرست امانت‌ها دریافت نشد. لطفاً دوباره تلاش کنید.');
        },
      });
  }

  renew(loan: MemberLoan): void {
    if (this.renewingId() !== null) return;

    this.renewingId.set(loan.id);
    this.error.set(null);
    this.message.set(null);

    this.service.renewLoan(loan.id)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: value => {
          this.renewingId.set(null);
          this.message.set(`امانت تمدید شد؛ سررسید: ${value.dueDate}`);
          this.loadLoans(this.loanPage());
        },
        error: (error: unknown) => {
          this.renewingId.set(null);
          this.error.set(apiErrorMessage(error, 'تمدید امانت انجام نشد.'));
          this.loadLoans(this.loanPage());
        },
      });
  }

  savePhone(): void {
    if (this.saving()) return;

    const phone = this.phoneDraft.trim();
    this.saving.set(true);
    this.error.set(null);

    this.service.updatePhone(phone)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: value => {
          this.profile.set(value);
          this.phoneDraft = value.phone ?? phone;
          this.saving.set(false);
          this.message.set('شمارهٔ همراه ذخیره شد.');
        },
        error: error => {
          this.saving.set(false);
          this.error.set(apiErrorMessage(error, 'ذخیرهٔ شماره انجام نشد.'));
        },
      });
  }

  reserve(bookId: number): void {
    if (this.reservationBusy()) return;

    this.reservationBusy.set(true);
    this.error.set(null);

    this.service.reserve(bookId)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.reservationBusy.set(false);
          this.message.set('درخواست رزرو ثبت شد.');
          this.loadReservations();
        },
        error: (error: unknown) => {
          this.reservationBusy.set(false);
          this.error.set(
            error instanceof HttpErrorResponse && error.status === 409
              ? 'برای این کتاب رزرو فعال دارید.'
              : 'ثبت رزرو ممکن نشد؛ پیش از تکرار، وضعیت رزروها را بازخوانی کنید.',
          );
          this.loadReservations();
        },
      });
  }

  async cancel(item: MemberReservation): Promise<void> {
    if (this.reservationBusy()) return;

    this.reservationBusy.set(true);
    let accepted = false;

    try {
      accepted = await this.confirm.confirm({
        title: 'لغو رزرو',
        message: `رزرو «${item.title}» لغو شود؟`,
        confirmLabel: 'لغو رزرو',
      });
    } catch {
      this.reservationBusy.set(false);
      this.error.set('پنجرهٔ تأیید باز نشد؛ رزرو تغییری نکرد.');
      return;
    }

    if (!accepted || this.destroy.destroyed) {
      this.reservationBusy.set(false);
      return;
    }

    this.error.set(null);
    this.service.cancelReservation(item.id)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.reservationBusy.set(false);
          this.message.set('رزرو لغو شد.');
          this.loadReservations();
        },
        error: error => {
          this.reservationBusy.set(false);
          this.error.set(apiErrorMessage(error, 'نتیجهٔ لغو مشخص نیست؛ پیش از تکرار فهرست را بررسی کنید.'));
          this.loadReservations();
        },
      });
  }

  loanStatusLabel(status: MemberLoan['status']): string {
    switch (status) {
      case 'ON_LOAN': return 'در امانت';
      case 'OVERDUE': return 'دیرکرد';
      case 'RETURNED': return 'بازگشته';
      case 'LOST': return 'گم‌شده؛ تحویل نسخه ثبت نشده';
      case 'DAMAGED': return 'تحویل‌شده با آسیب';
      case 'CLAIMED_RETURNED': return 'ادعای بازگشت؛ نیازمند بررسی';
    }
  }

  dueLabel(value: string): string {
    if (!parseIsoDate(value)) return 'سررسید نامشخص';

    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());

    const part = (key: string): number =>
      Number(parts.find(item => item.type === key)?.value);
    const todayIso = `${part('year')}-${String(part('month')).padStart(2, '0')}-${String(part('day')).padStart(2, '0')}`;

    // ISO dates are safe for calendar-day arithmetic once both values are validated.
    const today = parseIsoDate(todayIso)!;
    const due = parseIsoDate(value)!;
    const days = Math.round((due.getTime() - today.getTime()) / 86_400_000);

    if (days < 0) return `${Math.abs(days)} روز از سررسید گذشته`;
    if (days === 0) return 'امروز سررسید است';
    return `${days} روز تا سررسید`;
  }

  loadFines(): void {
    if (this.finesLoading()) return;

    this.finesLoading.set(true);
    this.finesError.set(null);

    this.service.fines()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: value => {
          this.fines.set(value);
          this.finePage.set(Math.min(this.finePage(), Math.max(0, Math.ceil(value.length / this.finePageSize) - 1)));
          this.finesLoading.set(false);
        },
        error: error => {
          this.finesLoading.set(false);
          this.finesError.set(apiErrorMessage(error, 'فهرست جریمه‌ها دریافت نشد.'));
        },
      });
  }

  /** Client-side paging only: /account/reservations returns at most 50 recent entries. */
  get visibleReservations(): MemberReservation[] {
    const start = this.reservationPage() * this.reservationPageSize;
    return this.reservations().slice(start, start + this.reservationPageSize);
  }

  get reservationPages(): number {
    return Math.ceil(this.reservations().length / this.reservationPageSize);
  }

  setReservationPage(page: number): void {
    if (!Number.isSafeInteger(page) || page < 0 || page >= this.reservationPages) return;
    this.reservationPage.set(page);
  }

  /** Client-side paging only: the current /account/fines contract returns a complete list. */
  get visibleFines(): MemberFine[] {
    const start = this.finePage() * this.finePageSize;
    return this.fines().slice(start, start + this.finePageSize);
  }

  get finePages(): number {
    return Math.ceil(this.fines().length / this.finePageSize);
  }

  setFinePage(page: number): void {
    if (!Number.isSafeInteger(page) || page < 0 || page >= this.finePages) return;
    this.finePage.set(page);
  }

  totalOutstandingFines(): number {
    return this.fines().reduce((total, fine) => total + (fine.outstandingAmount || 0), 0);
  }

  formatFineAmount(value: number): string {
    return new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(value || 0);
  }

  fineStatusLabel(status: MemberFine['status']): string {
    switch (status) {
      case 'OUTSTANDING': return 'پرداخت‌نشده';
      case 'PARTIALLY_PAID': return 'پرداخت جزئی';
      case 'PAID': return 'تسویه‌شده';
      case 'WAIVED': return 'بخشوده‌شده';
    }
  }

  loadNotificationPreferences(): void {
    if (this.preferencesLoading || this.preferencesSaving) return;

    this.preferencesLoading = true;
    this.preferencesError = '';

    this.notificationPreferenceService.getMine()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: value => {
          this.notificationPreferences = { ...value };
          this.preferencesLoading = false;
        },
        error: error => {
          this.preferencesLoading = false;
          this.preferencesError = apiErrorMessage(error, 'ترجیحات اعلان دریافت نشد.');
        },
      });
  }

  saveNotificationPreferences(): void {
    if (this.preferencesSaving || this.preferencesLoading) return;

    const start = this.notificationPreferences.quietHoursStart?.trim() || null;
    const end = this.notificationPreferences.quietHoursEnd?.trim() || null;
    if ((start === null) !== (end === null)) {
      this.preferencesError = 'برای ساعت سکوت، هر دو زمان «از» و «تا» را وارد کنید یا هر دو را خالی بگذارید.';
      return;
    }

    const preferences = {
      ...this.notificationPreferences,
      quietHoursStart: start,
      quietHoursEnd: end,
    };

    this.preferencesSaving = true;
    this.preferencesError = '';
    this.preferencesMessage = '';

    this.notificationPreferenceService.saveMine(preferences)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: value => {
          this.notificationPreferences = { ...value };
          this.preferencesSaving = false;
          this.preferencesMessage = 'ترجیحات اعلان ذخیره شد.';
        },
        error: error => {
          this.preferencesSaving = false;
          this.preferencesError = apiErrorMessage(error, 'ذخیرهٔ ترجیحات اعلان انجام نشد.');
        },
      });
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/']);
  }

  loadReservations(): void {
    this.reservationsRequest?.unsubscribe();
    this.reservationsLoading.set(true);
    this.reservationsError.set(null);

    this.reservationsRequest = this.service.reservations()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: value => {
          this.reservations.set(value);
          this.reservationPage.set(Math.min(
            this.reservationPage(),
            Math.max(0, Math.ceil(value.length / this.reservationPageSize) - 1),
          ));
          this.reservationsLoading.set(false);
        },
        error: error => {
          this.reservationsLoading.set(false);
          this.reservationsError.set(apiErrorMessage(error, 'فهرست رزروها دریافت نشد.'));
        },
      });
  }
}
