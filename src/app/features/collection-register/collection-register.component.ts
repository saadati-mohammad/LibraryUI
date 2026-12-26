import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { DateInputComponent } from '../../shared/component/date-input/date-input.component';

type RegisterKind = 'acquisitions' | 'serials' | 'theses';
interface RegisterItem { id: number; title: string; status?: string | null; requestedBy?: string | null; vendor?: string | null; issn?: string | null; issueLabel?: string | null; expectedDate?: string | null; author?: string | null; advisor?: string | null; degree?: string | null; embargoUntil?: string | null; }
@Component({ selector: 'app-collection-register', imports: [FormsModule, DateInputComponent], changeDetection: ChangeDetectionStrategy.Eager, templateUrl: './collection-register.component.html', styleUrl: '../admin/admin-page.css' })
export class CollectionRegisterComponent implements OnInit {
  private readonly http = inject(HttpClient); private readonly destroy = inject(DestroyRef); private request?: Subscription;
  private readonly url = `${environment.apiUrl}/admin`;
  readonly kinds: { key: RegisterKind; label: string }[] = [{ key: 'acquisitions', label: 'درخواست تهیه' }, { key: 'serials', label: 'شماره‌های نشریه' }, { key: 'theses', label: 'پایان‌نامه' }];
  kind: RegisterKind = 'acquisitions'; items: RegisterItem[] = []; loading = false; saving = false; error = ''; operationError = ''; message = '';
  title = ''; requestedBy = ''; vendor = ''; issn = ''; issueLabel = ''; expectedDate: string | null = null; author = ''; advisor = ''; degree = ''; embargoUntil: string | null = null;
  ngOnInit(): void { this.load(); }
  select(kind: RegisterKind): void { if (this.saving) return; this.kind = kind; this.clear(); this.message = ''; this.operationError = ''; this.load(); }
  load(): void {
    this.request?.unsubscribe(); this.items = []; this.loading = true; this.error = '';
    this.request = this.http.get<RegisterItem[]>(`${this.url}/${this.kind}`).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: value => { this.items = value; this.loading = false; },
      error: error => { this.error = apiErrorMessage(error, 'فهرست دریافت نشد.'); this.loading = false; },
    });
  }
  create(): void {
    if (this.saving || this.loading) return;
    const maxTitle = this.kind === 'theses' ? 400 : 300;
    if (!this.title.trim() || this.title.trim().length > maxTitle || this.requestedBy.length > 254 || this.vendor.length > 200 || this.issn.length > 80 || this.issueLabel.length > 120 || this.author.length > 200 || this.advisor.length > 200 || this.degree.length > 120) { this.operationError = 'عنوان و طول فیلدها را بررسی کنید.'; return; }
    const kind = this.kind;
    const body = kind === 'acquisitions' ? { title: this.title.trim(), requestedBy: this.requestedBy.trim() || null, vendor: this.vendor.trim() || null }
      : kind === 'serials' ? { title: this.title.trim(), issn: this.issn.trim() || null, issueLabel: this.issueLabel.trim() || null, expectedDate: this.expectedDate || null }
      : { title: this.title.trim(), author: this.author.trim() || null, advisor: this.advisor.trim() || null, degree: this.degree.trim() || null, embargoUntil: this.embargoUntil || null };
    this.saving = true; this.error = ''; this.operationError = ''; this.message = '';
    this.http.post<RegisterItem>(`${this.url}/${kind}`, body).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => { this.saving = false; this.clear(); this.message = 'رکورد ثبت شد.'; this.load(); },
      error: error => { this.saving = false; this.operationError = `${apiErrorMessage(error, 'ثبت رکورد ممکن نشد.')} پیش از تکرار فهرست را بازخوانی کنید.`; },
    });
  }
  private clear(): void { this.title = ''; this.requestedBy = ''; this.vendor = ''; this.issn = ''; this.issueLabel = ''; this.expectedDate = null; this.author = ''; this.advisor = ''; this.degree = ''; this.embargoUntil = null; }
}
