import { isPlatformBrowser } from '@angular/common';
import { Component, DestroyRef, OnInit, PLATFORM_ID, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterModule } from '@angular/router';
import { BaseChartDirective } from 'ng2-charts';
import { Chart, ChartConfiguration, registerables } from 'chart.js';
import { BookLoanModel } from '../../core/model/bookLoanModel';
import { DashboardSummaryModel, MonthlyLoanCount } from '../../core/model/dashboard.model';
import { DashboardService } from '../../core/service/dashboard.service';
import { parseIsoDate } from '../../core/util/date.util';
import { CHART_THEME } from '../../core/util/chart-theme.util';
import { FaIconComponent } from '../../ui/icon/icon.component';

// chart.js is configured exactly once, at module load. `registerables` is idempotent, so
// this also covers the (unlikely) case of the dashboard chunk being evaluated twice.
Chart.register(...registerables);

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

/** Converts the ASCII digits of a number to Persian digits for a consistently RTL UI. */
export function toPersianDigits(value: number | string): string {
  return String(value).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)]);
}

/** `yyyy-MM` → Jalali month and year; falls back to the raw label when the shape is unexpected. */
function formatMonthLabel(month: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month ?? '');
  if (!match) {
    return month ?? '';
  }
  const monthIndex = Number(match[2]) - 1;
  if (monthIndex < 0 || monthIndex > 11) return month;
  const middleOfMonth = new Date(Date.UTC(Number(match[1]), monthIndex, 15));
  const parts = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    month: 'long', year: 'numeric', timeZone: 'UTC',
  }).formatToParts(middleOfMonth);
  const name = parts.find((part) => part.type === 'month')?.value ?? match[2];
  const year = parts.find((part) => part.type === 'year')?.value ?? '';
  return `${name} ${year}`.trim();
}

/** Persian rendering of an ISO `yyyy-MM-dd` date. */
function formatPersianDate(value: string | null | undefined): string {
  const date = parseIsoDate(value);
  if (!date) {
    return value ?? '---';
  }
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

const LOAN_STATUS_LABELS: Record<string, string> = {
  ON_LOAN: 'در امانت',
  RETURNED: 'بازگشتی',
  OVERDUE: 'دیرکرد',
};

/**
 * Management dashboard.
 *
 * Every figure is read from `GET /api/dashboard/summary`. The previous version issued six
 * list requests and **fabricated the loan-activity series with `Math.random()`** while
 * labelling it as real data; that mock chart is gone, and the monthly series now comes
 * from the API. The chart is also paired with an accessible table fallback, because a
 * `<canvas>` has no accessible content of its own.
 */
@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [FaIconComponent, 
    RouterModule,
    MatButtonModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    BaseChartDirective
],
  templateUrl: './dashboard.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent implements OnInit {
  private readonly dashboardService = inject(DashboardService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly isLoading = signal(true);
  readonly error = signal<string | null>(null);
  readonly summary = signal<DashboardSummaryModel | null>(null);
  /** Month labels paired with counts, used by the accessible table fallback. */
  readonly monthlyRows = signal<{ label: string; count: number }[]>([]);
  /** Card values while the count-up runs; ends exactly on the server values. */
  readonly displayedCounts = signal<Record<string, number>>({});

  readonly monthlyLoansChartData: ChartConfiguration<'bar'>['data'] = {
    labels: [],
    datasets: [
      {
        data: [],
        label: 'تعداد امانت‌ها',
        backgroundColor: CHART_THEME.barFill,
        hoverBackgroundColor: CHART_THEME.barHover,
        borderColor: CHART_THEME.barBorder,
        borderRadius: 6,
        maxBarThickness: 32,
      },
    ],
  };

  readonly monthlyLoansChartOptions: ChartConfiguration<'bar'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 300 },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: CHART_THEME.axisTick, font: { family: 'Vazirmatn, Tahoma, sans-serif' } },
      },
      y: {
        beginAtZero: true,
        ticks: {
          color: CHART_THEME.axisTick,
          precision: 0,
          font: { family: 'Vazirmatn, Tahoma, sans-serif' },
        },
        grid: { color: CHART_THEME.grid },
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: CHART_THEME.tooltipBackground,
        titleColor: CHART_THEME.tooltipTitle,
        bodyColor: CHART_THEME.grid,
        padding: 12,
        cornerRadius: 6,
        callbacks: {
          label: (context) => `${toPersianDigits(context.parsed.y ?? 0)} امانت`,
        },
      },
    },
  };

  readonly monthlyLoansChartType = 'bar' as const;

  ngOnInit(): void {
    this.loadSummary();
  }

  /** Reloads the summary; bound to the refresh button and to the error-state retry. */
  loadSummary(): void {
    this.isLoading.set(true);
    this.error.set(null);
    this.dashboardService
      .getSummary()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (summary) => {
          this.applySummary(summary);
          this.isLoading.set(false);
        },
        error: (httpError: unknown) => {
          this.summary.set(null);
          this.monthlyRows.set([]);
          this.resetChart();
          this.error.set(this.describeError(httpError));
          this.isLoading.set(false);
        },
      });
  }

  formatDate(value: string | null | undefined): string {
    return formatPersianDate(value);
  }

  toPersian(value: number | string | null | undefined): string {
    return value === null || value === undefined ? '---' : toPersianDigits(value);
  }

  personName(loan: BookLoanModel): string {
    return `${loan.personFirstName ?? ''} ${loan.personLastName ?? ''}`.trim() || '---';
  }

  statusLabel(status: string): string {
    return LOAN_STATUS_LABELS[status] ?? status;
  }

  // --- Internals ------------------------------------------------------------

  private applySummary(summary: DashboardSummaryModel): void {
    this.summary.set(summary);
    this.runCountUp(summary);

    const series: MonthlyLoanCount[] = Array.isArray(summary?.monthlyLoans)
      ? summary.monthlyLoans
      : [];
    const labels = series.map((point) => formatMonthLabel(point.month));
    const counts = series.map((point) => Number(point.count) || 0);

    this.monthlyLoansChartData.labels = labels;
    this.monthlyLoansChartData.datasets[0].data = counts;
    this.monthlyRows.set(
      series.map((point, index) => ({
        label: labels[index],
        count: counts[index],
      })),
    );
  }

  /** Row 123: animate the four cards from 0 to the server values, ~600ms.
      With `prefers-reduced-motion` the finals are shown immediately. */
  private static readonly COUNT_FIELDS = ['totalBooks', 'totalPersons', 'activeLoans', 'overdueLoans', 'activeReservations'] as const;

  private runCountUp(summary: DashboardSummaryModel): void {
    const finals: Record<string, number> = {};
    for (const field of DashboardComponent.COUNT_FIELDS) {
      finals[field] = Number(summary[field]) || 0;
    }
    const prefersReduced = this.isBrowser && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || typeof window.requestAnimationFrame !== 'function') {
      this.displayedCounts.set(finals);
      return;
    }
    if (this.destroyRef.destroyed) return;
    const startedAt = performance.now();
    const tick = (now: number) => {
      if (this.destroyRef.destroyed) return;
      const progress = Math.min(1, (now - startedAt) / 600);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current: Record<string, number> = {};
      for (const field of DashboardComponent.COUNT_FIELDS) {
        current[field] = Math.round(finals[field] * eased);
      }
      this.displayedCounts.set(current);
      if (progress < 1) window.requestAnimationFrame(tick);
      else this.displayedCounts.set(finals);
    };
    window.requestAnimationFrame(tick);
  }

  private resetChart(): void {
    this.monthlyLoansChartData.labels = [];
    this.monthlyLoansChartData.datasets[0].data = [];
  }

  private describeError(error: unknown): string {
    if (!this.isBrowser) {
      return 'خطا در بارگذاری اطلاعات داشبورد.';
    }
    const httpError = error as { error?: { message?: string }; message?: string; status?: number };
    if (httpError?.status === 403) {
      return 'دسترسی به اطلاعات داشبورد مجاز نیست.';
    }
    return (
      httpError?.error?.message ||
      httpError?.message ||
      'خطا در بارگذاری اطلاعات داشبورد. لطفاً دوباره تلاش کنید.'
    );
  }
}
