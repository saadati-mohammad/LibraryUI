import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { ConfirmationService } from '../../shared/service/confirmation.service';

interface Setting {
  settingKey: string;
  settingValue: string | null;
  description: string | null;
  updatedAt: string;
  updatedBy: string | null;
}

export type SettingValueType = 'int' | 'boolean' | 'string';

export interface KnownSettingSchema {
  key: string;
  type: SettingValueType;
  defaultValue: string;
  group: string;
  effect: string;
  min?: number;
  max?: number;
}

/**
 * Rows 14/146/183: the setting keys the server actually consumes (verified in
 * BookLoanService/ReservationService/OverdueFineService/FeatureFlagService),
 * with their type, server default and practical effect. Keys outside this
 * catalog (and dynamic `feature.*` flags) are edited with an explicit warning
 * instead of silent free-text acceptance.
 */
export const SETTINGS_SCHEMA: KnownSettingSchema[] = [
  {
    key: 'loans.defaultMaxActiveLoans', type: 'int', defaultValue: '5', group: 'امانت', min: 1, max: 100,
    effect: 'سقف پیش‌فرض تعداد امانت فعال وقتی برای عضو طرح مشخصی نیست.',
  },
  {
    key: 'loans.blockOnOutstandingFines', type: 'boolean', defaultValue: 'true', group: 'امانت',
    effect: 'وقتی true است عضو دارای جریمهٔ باز نمی‌تواند امانت جدید بگیرد.',
  },
  {
    key: 'reservation.max-active-per-person', type: 'int', defaultValue: '3', group: 'رزرو', min: 0, max: 50,
    effect: 'حداکثر تعداد رزرو فعال برای هر عضو.',
  },
  {
    key: 'fines.currency', type: 'string', defaultValue: 'IRR', group: 'جریمه',
    effect: 'واحد پول جریمه‌های صادرشده (کد سه‌حرفی بزرگ لاتین).',
  },
];

export function settingSchema(key: string): KnownSettingSchema | null {
  const exact = SETTINGS_SCHEMA.find((schema) => schema.key === key);
  if (exact) return exact;
  if (key.startsWith('feature.')) {
    return {
      key, type: 'boolean', defaultValue: 'false', group: 'قابلیت‌ها',
      effect: 'پرچم قابلیت؛ پیش‌فرض false و فقط true/false معتبر است.',
    };
  }
  return null;
}

export function settingGroup(key: string): string {
  if (key.startsWith('loans.')) return 'امانت';
  if (key.startsWith('reservation.')) return 'رزرو';
  if (key.startsWith('fines.')) return 'جریمه';
  if (key.startsWith('feature.')) return 'قابلیت‌ها';
  return 'سایر';
}

/**
 * Row 183: semantic validation before anything reaches the server. Unknown
 * keys intentionally return null here — the caller warns about them instead
 * of blocking, because the server may consume keys this catalog does not know.
 */
export function validateSettingValue(key: string, value: string): string | null {
  if (value.length > 4000) return 'طول مقدار بیشتر از حد مجاز است.';
  const schema = settingSchema(key);
  if (!schema) return null;
  if (schema.type === 'int') {
    if (!/^-?\d+$/.test(value.trim())) return `مقدار «${key}» باید عدد صحیح باشد.`;
    const parsed = Number(value);
    if (schema.min !== undefined && parsed < schema.min) return `مقدار «${key}» باید دست‌کم ${schema.min} باشد.`;
    if (schema.max !== undefined && parsed > schema.max) return `مقدار «${key}» حداکثر ${schema.max} است.`;
  } else if (schema.type === 'boolean') {
    if (value !== 'true' && value !== 'false') return `مقدار «${key}» باید true یا false باشد.`;
  } else if (key === 'fines.currency') {
    if (!/^[A-Z]{3}$/.test(value)) return 'کد ارز باید سه حرف بزرگ لاتین باشد (مثل IRR).';
  }
  return null;
}

interface SettingGroupView {
  group: string;
  items: Setting[];
}

@Component({
  selector: 'app-settings',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './settings.component.html',
  styleUrl: '../admin/admin-page.css',
})
export class SettingsComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly destroy = inject(DestroyRef);
  private readonly confirm = inject(ConfirmationService);
  private readonly url = `${environment.apiUrl}/admin/settings`;

  settings: Setting[] = [];
  selected: Setting | null = null;
  value = '';
  description = '';
  loading = false;
  saving = false;
  error = '';
  message = '';
  query = '';

  // Row 14: create a brand-new key (the server PUT is an upsert).
  creating = false;
  newKey = '';
  newValue = '';
  newDescription = '';

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    if (this.loading) return;
    this.loading = true;
    this.error = '';
    this.http.get<Setting[]>(this.url).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: (settings) => {
        this.settings = settings;
        this.loading = false;
      },
      error: (error) => {
        this.loading = false;
        this.error = apiErrorMessage(error, 'تنظیمات دریافت نشد.');
      },
    });
  }

  /** Groups in display order: known operational groups first, «سایر» last. */
  groupedSettings(): SettingGroupView[] {
    const order = ['امانت', 'رزرو', 'جریمه', 'قابلیت‌ها', 'سایر'];
    const needle = this.query.trim().toLowerCase();
    const visible = needle
      ? this.settings.filter((s) => `${s.settingKey} ${s.description ?? ''}`.toLowerCase().includes(needle))
      : this.settings;
    return order
      .map((group) => ({ group, items: visible.filter((s) => settingGroup(s.settingKey) === group) }))
      .filter((view) => view.items.length > 0);
  }

  /** Placeholder hint for a new key: the server default when the schema knows the key. */
  get newValuePlaceholder(): string {
    const schema = this.schemaOf(this.newKey.trim());
    return schema ? 'پیش‌فرض سرور: ' + schema.defaultValue : '';
  }

  schemaOf(key: string): KnownSettingSchema | null {
    return settingSchema(key);
  }

  edit(setting: Setting): void {
    if (this.saving) return;
    this.selected = setting;
    this.creating = false;
    this.value = setting.settingValue ?? '';
    this.description = setting.description ?? '';
    this.error = '';
    this.message = '';
  }

  cancel(): void {
    if (this.saving) return;
    this.selected = null;
    this.value = '';
    this.description = '';
  }

  startCreate(): void {
    if (this.saving) return;
    this.selected = null;
    this.creating = !this.creating;
    this.error = '';
    this.message = '';
  }

  /**
   * Row 183: re-read the current server value before saving. If another admin
   * changed it since this page loaded, abort instead of silently overwriting.
   */
  private async assertUnchanged(key: string, loadedValue: string | null): Promise<boolean> {
    const current = await firstValueFrom(
      this.http.get<Setting>(`${this.url}/${encodeURIComponent(key)}`),
    );
    return (current.settingValue ?? '') === (loadedValue ?? '');
  }

  async save(): Promise<void> {
    const selected = this.selected;
    if (!selected || this.saving) return;
    const invalid = validateSettingValue(selected.settingKey, this.value)
      ?? (this.description.length > 1000 ? 'طول توضیح بیشتر از حد مجاز است.' : null);
    if (invalid) {
      this.error = invalid;
      return;
    }
    this.saving = true;
    this.error = '';
    this.message = '';
    try {
      const unchanged = await this.assertUnchanged(selected.settingKey, selected.settingValue);
      if (!unchanged) {
        this.saving = false;
        this.error = `مقدار «${selected.settingKey}» روی سرور تغییر کرده است؛ فهرست بازخوانی شد و ویرایش باید از نو انجام شود.`;
        this.load();
        return;
      }
    } catch {
      this.saving = false;
      this.error = 'مقدار فعلی از سرور خوانده نشد؛ ذخیره لغو شد. دوباره تلاش کنید.';
      return;
    }
    const schema = settingSchema(selected.settingKey);
    const ok = await this.confirm.confirm({
      title: 'ذخیره تنظیم',
      message: schema
        ? `مقدار تنظیم «${selected.settingKey}» با نوع ${schema.type === 'int' ? 'عدد صحیح' : schema.type === 'boolean' ? 'بولی' : 'متنی'} ذخیره شود؟ اثر آن: ${schema.effect}`
        : `«${selected.settingKey}» در کاتالوگ کلیدهای شناخته‌شده نیست و ممکن است در سرور اثری نداشته باشد. با این حال ذخیره شود؟`,
      confirmLabel: 'ذخیره',
    });
    if (!ok || this.destroy.destroyed) {
      this.saving = false;
      return;
    }
    const body = { value: this.value, description: this.description };
    this.http.put<Setting>(`${this.url}/${encodeURIComponent(selected.settingKey)}`, body)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.saving = false;
          this.cancel();
          this.message = 'تنظیم ذخیره شد.';
          this.load();
        },
        error: (error) => {
          this.saving = false;
          this.error = `${apiErrorMessage(error, 'ذخیره تنظیم ممکن نشد.')} پیش از تکرار، مقدار را از سرور بازخوانی کنید.`;
        },
      });
  }

  /** Row 14: create a new key; known keys must be edited from the list instead. */
  async create(): Promise<void> {
    if (this.saving) return;
    const key = this.newKey.trim();
    if (!/^[A-Za-z0-9._-]+$/.test(key)) {
      this.error = 'کلید فقط می‌تواند حرف، رقم، نقطه، خط‌تیره و زیرخط داشته باشد.';
      return;
    }
    if (this.settings.some((s) => s.settingKey === key)) {
      this.error = `کلید «${key}» از قبل وجود دارد؛ آن را از فهرست ویرایش کنید.`;
      return;
    }
    const invalid = validateSettingValue(key, this.newValue)
      ?? (this.newDescription.length > 1000 ? 'طول توضیح بیشتر از حد مجاز است.' : null);
    if (invalid) {
      this.error = invalid;
      return;
    }
    const schema = settingSchema(key);
    this.saving = true;
    this.error = '';
    this.message = '';
    const ok = await this.confirm.confirm({
      title: 'ایجاد تنظیم',
      message: schema
        ? `کلید «${key}» با مقدار پیش‌فرض کاتالوگ (${schema.defaultValue}) ساخته شود؟ اثر آن: ${schema.effect}`
        : `کلید ناشناختهٔ «${key}» ساخته شود؟ ممکن است هیچ اثری در سرور نداشته باشد.`,
      confirmLabel: 'ایجاد',
    });
    if (!ok || this.destroy.destroyed) {
      this.saving = false;
      return;
    }
    this.http.put<Setting>(`${this.url}/${encodeURIComponent(key)}`, {
      value: this.newValue,
      description: this.newDescription,
    }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => {
        this.saving = false;
        this.creating = false;
        this.newKey = '';
        this.newValue = '';
        this.newDescription = '';
        this.message = 'تنظیم جدید ساخته شد.';
        this.load();
      },
      error: (error) => {
        this.saving = false;
        this.error = `${apiErrorMessage(error, 'ساخت تنظیم ممکن نشد.')} پیش از تکرار، فهرست را بازخوانی کنید.`;
      },
    });
  }
}
