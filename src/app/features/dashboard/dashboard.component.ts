import { isPlatformBrowser } from '@angular/common';
import { Component, DestroyRef, OnInit, PLATFORM_ID, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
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
import { apiErrorMessage } from '../../core/util/api-error.util';
import { FaIconComponent } from '../../ui/icon/icon.component';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { EmptyStateComponent } from '../../shared/component/empty-state/empty-state.component';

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
    timeZone: 'UTC',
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
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent implements OnInit {
  private readonly dashboardService = inject(DashboardService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private summaryRequest?: Subscription;
  private summaryRequestId = 0;
  private countUpFrame: number | null = null;
  private countUpGeneration = 0;

  readonly isLoading = signal(true);
  readonly error = signal<string | null>(null);
  readonly summary = signal<DashboardSummaryModel | null>(null);
  /** Month labels paired with counts, used by the accessible table fallback. */
  readonly monthlyRows = signal<{ label: string; count: number }[]>([]);
  /** Card values while the count-up runs; ends exactly on the server values. */
  readonly displayedCounts = signal<Record<string, number>>({});
  readonly showMonthlyTable = signal(false);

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
    this.destroyRef.onDestroy(() => {
      this.summaryRequest?.unsubscribe();
      this.cancelCountUp();
    });
    this.loadSummary();
  }

  /** Reloads the summary; bound to the refresh button and to the error-state retry. */
  loadSummary(): void {
    const requestId = ++this.summaryRequestId;
    this.summaryRequest?.unsubscribe();
    this.cancelCountUp();
    this.summaryRequest = undefined;
    this.isLoading.set(true);
    this.error.set(null);

    this.summaryRequest = this.dashboardService
      .getSummary()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: summary => {
          if (requestId !== this.summaryRequestId) return;
          this.summaryRequest = undefined;
          this.applySummary(summary);
          this.isLoading.set(false);
        },
        error: error => {
          if (requestId !== this.summaryRequestId) return;
          this.summaryRequest = undefined;
          this.summary.set(null);
          this.monthlyRows.set([]);
          this.displayedCounts.set({});
          this.resetChart();
          this.error.set(apiErrorMessage(error, 'خطا در بارگذاری اطلاعات داشبورد. لطفاً دوباره تلاش کنید.'));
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

    this.monthlyLoansChartData = {
      ...this.monthlyLoansChartData,
      labels,
      datasets: this.monthlyLoansChartData.datasets.map((dataset, index) =>
        index === 0 ? { ...dataset, data: counts } : { ...dataset },
      ),
    };
    this.monthlyRows.set(
      series.map((point, index) => ({
        label: labels[index],
        count: counts[index],
      })),
    );
  }

  /** Animate KPI cards from 0 to their real server values, while respecting reduced motion. */
  private static readonly COUNT_FIELDS = ['totalBooks', 'totalPersons', 'activeLoans', 'overdueLoans', 'activeReservations'] as const;

  private cancelCountUp(): void {
    this.countUpGeneration++;
    if (this.countUpFrame !== null && this.isBrowser) {
      window.cancelAnimationFrame(this.countUpFrame);
    }
    this.countUpFrame = null;
  }

  private runCountUp(summary: DashboardSummaryModel): void {
    this.cancelCountUp();

    const finals: Record<string, number> = {};
    for (const field of DashboardComponent.COUNT_FIELDS) {
      const value = Number(summary[field]);
      finals[field] = Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
    }

    const prefersReduced = this.isBrowser
      && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Avoid touching browser globals during SSR or when animation is disabled.
    if (!this.isBrowser || prefersReduced || typeof window.requestAnimationFrame !== 'function') {
      this.displayedCounts.set(finals);
      return;
    }
    if (this.destroyRef.destroyed) return;

    const generation = this.countUpGeneration;
    const startedAt = window.performance.now();
    const tick = (now: number): void => {
      if (this.destroyRef.destroyed || generation !== this.countUpGeneration) return;

      const progress = Math.min(1, (now - startedAt) / 600);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current: Record<string, number> = {};
      for (const field of DashboardComponent.COUNT_FIELDS) {
        current[field] = Math.round(finals[field] * eased);
      }
      this.displayedCounts.set(current);

      if (progress < 1) {
        this.countUpFrame = window.requestAnimationFrame(tick);
      } else {
        this.countUpFrame = null;
        this.displayedCounts.set(finals);
      }
    };

    this.countUpFrame = window.requestAnimationFrame(tick);
  }

  private resetChart(): void {
    this.monthlyLoansChartData = {
      ...this.monthlyLoansChartData,
      labels: [],
      datasets: this.monthlyLoansChartData.datasets.map(dataset => ({ ...dataset, data: [] })),
    };
  }
}
