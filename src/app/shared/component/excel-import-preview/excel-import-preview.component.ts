import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { ExcelImportResult } from '../../../core/model/paginated-response.model';

/** Presents only preview facts actually returned by the import API. */
@Component({
  selector: 'app-excel-import-preview',
  standalone: true,
  templateUrl: './excel-import-preview.component.html',
  styleUrl: './excel-import-preview.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExcelImportPreviewComponent {
  @Input({ required: true }) result!: ExcelImportResult;
  @Input() entityLabel = 'رکورد';
  @Input() testId = '';

  number(value: number | null | undefined): string {
    return new Intl.NumberFormat('fa-IR').format(value ?? 0);
  }

  get fileFingerprint(): string | null {
    const value = this.result?.fileSha256?.trim();
    return value && /^[a-f\d]{64}$/i.test(value) ? value : null;
  }

  get expiryLabel(): string | null {
    const value = this.result?.expiresAt;
    if (!value) return null;
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return null;
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Tehran',
    }).format(date);
  }

  get isExpired(): boolean {
    const value = this.result?.expiresAt;
    if (!value) return false;
    const expiry = new Date(value).getTime();
    return Number.isFinite(expiry) && expiry <= Date.now();
  }
}
