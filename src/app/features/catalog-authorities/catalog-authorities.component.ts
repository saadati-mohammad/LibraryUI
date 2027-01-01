import { HttpClient, HttpParams } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { environment } from '../../../environments/environment';
import { apiErrorMessage } from '../../core/util/api-error.util';
import { compareFa } from '../../core/util/persian-text.util';
import { normalizeFaInput } from '../../core/util/persian-text.util';
import { TabItem, TabsComponent } from '../../shared/component/tabs/tabs.component';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { EmptyStateComponent } from '../../shared/component/empty-state/empty-state.component';
import { LoadingStateComponent } from '../../shared/component/loading-state/loading-state.component';
import { ButtonComponent } from '../../ui/button/button.component';

type AuthorityType = 'authors' | 'publishers' | 'subjects';
interface Authority { id: number; name: string; sortName?: string | null; authorityRef?: string | null; place?: string | null; scheme?: string | null; code?: string | null; }

@Component({
  selector: 'app-catalog-authorities', imports: [FormsModule, TabsComponent, InlineAlertComponent, EmptyStateComponent, LoadingStateComponent, ButtonComponent], changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './catalog-authorities.component.html', styleUrl: '../admin/admin-page.css',
})
export class CatalogAuthoritiesComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly destroy = inject(DestroyRef);
  private readonly url = `${environment.apiUrl}/catalog`;
  private request?: Subscription;
  readonly types: { key: AuthorityType; label: string }[] = [
    { key: 'authors', label: 'پدیدآورندگان' }, { key: 'publishers', label: 'ناشران' }, { key: 'subjects', label: 'موضوع‌ها' },
  ];
  readonly tabs: TabItem[] = [
    { id: 'authors', label: 'پدیدآورندگان' },
    { id: 'publishers', label: 'ناشران' },
    { id: 'subjects', label: 'موضوع‌ها' },
  ];
  selected: AuthorityType = 'authors'; items: Authority[] = []; query = ''; loading = false; saving = false; error = ''; operationError = ''; message = '';
  get visibleItems(): Authority[] {
    const query = normalizeFaInput(this.query).trim().toLocaleLowerCase();
    return this.items.filter(item => !query || normalizeFaInput(item.name).toLocaleLowerCase().includes(query));
  }
  selectTab(value: string): void {
    if (this.types.some(type => type.key === value)) this.changeType(value as AuthorityType);
  }
  name = ''; sortName = ''; authorityRef = ''; place = ''; scheme = ''; code = '';
  ngOnInit(): void { this.load(); }
  changeType(type: AuthorityType): void {
    if (this.saving) return;
    this.selected = type; this.query = ''; this.items = []; this.error = ''; this.operationError = ''; this.message = '';
    this.clearDraft(); this.load();
  }
  load(): void {
    this.request?.unsubscribe(); this.loading = true; this.error = ''; this.items = [];
    const type = this.selected;
    const params = type !== 'publishers' && this.query.trim() ? new HttpParams().set('q', this.query.trim()) : new HttpParams();
    this.request = this.http.get<Authority[]>(`${this.url}/${type}`, { params }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: items => { this.items = [...items].sort((a, b) => compareFa(a.name, b.name)); this.loading = false; },
      error: error => { this.error = apiErrorMessage(error, 'فهرست دریافت نشد.'); this.loading = false; },
    });
  }
  create(): void {
    if (this.saving) return;
    if (!this.name.trim() || this.name.trim().length > 200 || this.sortName.length > 200 || this.authorityRef.length > 100 || this.place.length > 200 || this.scheme.length > 50 || this.code.length > 100) {
      this.operationError = 'نام و طول اطلاعات را بررسی کنید.'; return;
    }
    const duplicate = this.items.some(item =>
      normalizeFaInput(item.name).trim().toLocaleLowerCase()
        === normalizeFaInput(this.name).trim().toLocaleLowerCase(),
    );
    if (duplicate) {
      this.operationError = 'رکوردی با همین نام در فهرست دریافت‌شده وجود دارد؛ پیش از ثبت دوباره، فهرست را بررسی کنید.';
      return;
    }
    const type = this.selected;
    const body = type === 'authors' ? { name: this.name.trim(), sortName: this.sortName.trim() || null, authorityRef: this.authorityRef.trim() || null }
      : type === 'publishers' ? { name: this.name.trim(), place: this.place.trim() || null }
      : { name: this.name.trim(), scheme: this.scheme.trim() || null, code: this.code.trim() || null };
    this.saving = true; this.operationError = ''; this.message = '';
    this.http.post<Authority>(`${this.url}/${type}`, body).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => { this.saving = false; this.clearDraft(); this.message = 'رکورد ثبت شد.'; this.load(); },
      error: error => { this.saving = false; this.operationError = `${apiErrorMessage(error, 'ثبت رکورد ممکن نشد.')} قبل از تکرار فهرست را بازخوانی کنید.`; },
    });
  }
  private clearDraft(): void { this.name = ''; this.sortName = ''; this.authorityRef = ''; this.place = ''; this.scheme = ''; this.code = ''; }
}
