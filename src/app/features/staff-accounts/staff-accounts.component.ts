import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { finalize } from 'rxjs';
import { AuthService } from '../../core/service/auth.service';
import { StaffAccountService } from '../../core/service/staff-account.service';
import { StaffAccount, StaffRole } from '../../core/model/staff-account.model';
import { Permission, permissionLabel as labelForPermission, permissionsForRole } from '../../core/security/permissions';
import { InlineAlertComponent } from '../../shared/component/inline-alert/inline-alert.component';
import { EmptyStateComponent } from '../../shared/component/empty-state/empty-state.component';
import { LoadingStateComponent } from '../../shared/component/loading-state/loading-state.component';
import { PaginationComponent } from '../../shared/component/pagination/pagination.component';
import { ButtonComponent } from '../../ui/button/button.component';
import { RadioGroupComponent, RadioOption } from '../../ui/radio-group/radio-group.component';
import { SelectComponent } from '../../ui/select/select.component';
import { ConfirmationService } from '../../shared/service/confirmation.service';

@Component({
  selector: 'app-staff-accounts',
  imports: [FormsModule, InlineAlertComponent, EmptyStateComponent, LoadingStateComponent, PaginationComponent, ButtonComponent, RadioGroupComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="staff-page" dir="rtl" lang="fa">
      <header class="page-heading"><div><p class="eyebrow">تنظیمات دسترسی</p><h1>حساب‌های کارکنان</h1>
        <p>حساب بسازید، نقش دسترسی را تغییر دهید یا دسترسی را موقتاً غیرفعال کنید.</p></div></header>
      @if (notice()) { <p class="notice" role="status">{{notice()}}</p> }
      @if (error()) {
        <app-inline-alert kind="error" title="عملیات حساب کارکنان ناموفق بود"
          [message]="error() || ''" [dismissible]="true"
          (dismissed)="error.set(null)" />
      }
      <section class="panel" aria-labelledby="formTitle">
        <h2 id="formTitle">{{editing() ? 'ویرایش حساب' : 'ساخت حساب کارکنان'}}</h2>
        <form (ngSubmit)="save()" #form="ngForm" class="account-form">
          @if (!editing()) {
            <label>نام کاربری<input name="username" [(ngModel)]="draft.username" required minlength="3" maxlength="80"
              pattern="[A-Za-z0-9][A-Za-z0-9._@+-]{2,79}" autocomplete="username"></label>
          } @else { <p class="username">نام کاربری: <b dir="ltr">{{editing()!.username}}</b></p> }
          <label>نام نمایشی<input name="displayName" [(ngModel)]="draft.displayName" required maxlength="160" autocomplete="name"></label>
          <label>ایمیل بازیابی<input name="email" [(ngModel)]="draft.email" type="email" required email maxlength="254" autocomplete="email" dir="ltr"></label>
          <app-radio-group groupId="staffRole" label="نقش دسترسی" name="role"
            [(ngModel)]="draft.role" [options]="staffRoleOptions"
            (ngModelChange)="draftRole.set($event)" required />
          <label>رمز عبور<input name="password" [(ngModel)]="draft.password" type="password"
            [required]="!editing()" [minlength]="editing() && !draft.password ? null : 12" maxlength="128" autocomplete="new-password"
            [placeholder]="editing() ? 'برای حفظ رمز فعلی خالی بگذارید' : 'حداقل ۱۲ نویسه'"></label>
          <div class="form-actions"><app-button type="submit" [disabled]="form.invalid" [loading]="saving()">{{saving() ? 'در حال ذخیره…' : editing() ? 'ذخیره تغییرات' : 'ایجاد حساب'}}</app-button>
            @if (editing()) { <app-button type="button" variant="secondary" (pressed)="cancelEdit()">انصراف</app-button> }</div>
        </form>
        <p class="help">رمز عبور حداقل ۱۲ نویسه است و به‌صورت هش‌شده ذخیره می‌شود. حساب غیرفعال حذف نمی‌شود و سوابقش باقی می‌ماند.</p>
        <div class="effective-permissions">
          <h3>مجوزهای مؤثر نقش انتخاب‌شده</h3>
          <ul>
            @for (permission of effectivePermissions(draftRole()); track permission) {
              <li>{{ permissionLabel(permission) }} <code dir="ltr">{{ permission }}</code></li>
            }
          </ul>
          <p class="help">این فهرست کاری است که همین رابط کاربری با این نقش اجازه می‌دهد؛ اعمال نهایی مجوزها همیشه سمت سرور انجام می‌شود.</p>
        </div>
      </section>
      <section class="panel" aria-labelledby="inviteTitle">
        <h2 id="inviteTitle">دعوت کارمند جدید</h2>
        <p class="help">ایمیل و نقش را وارد کنید؛ پیوند یک‌بارمصرف پذیرش مستقیماً به ایمیل کارمند ارسال می‌شود. حساب و رمز فقط پس از تکمیل فرم پذیرش توسط خود کارمند ساخته می‌شوند.</p>
        <form (ngSubmit)="invite()" #inviteForm="ngForm" class="account-form">
          <label>ایمیل کارمند<input name="inviteEmail" [(ngModel)]="inviteDraft.email" type="email" required email maxlength="254" autocomplete="email" dir="ltr"></label>
          <app-radio-group groupId="inviteRole" label="نقش دسترسی" name="inviteRole"
            [(ngModel)]="inviteDraft.role" [options]="staffRoleOptions" required />
          <div class="form-actions"><app-button type="submit" [disabled]="inviteForm.invalid" [loading]="inviting()">{{inviting() ? 'در حال ارسال…' : 'ارسال دعوت ایمیلی'}}</app-button></div>
        </form>
        @if (invitationSent()) {
          <p class="notice invite-result" role="status">{{invitationSent()}}</p>
        }
      </section>
      <section class="panel" aria-labelledby="listTitle"><div class="section-heading"><h2 id="listTitle">فهرست حساب‌ها</h2>
        <app-button type="button" variant="secondary" size="small" [disabled]="loading()" [loading]="loading()" (pressed)="load()">به‌روزرسانی</app-button></div>
        <div class="list-filters">
          <label for="accountSearch">جست‌وجوی نام، نام کاربری یا ایمیل</label>
          <input id="accountSearch" type="search" [value]="query()" (input)="setQuery($any($event.target).value)" autocomplete="off" />
          <label for="accountState">وضعیت حساب</label>
          <app-select selectId="accountState" ariaLabel="وضعیت حساب"
            [value]="stateFilter()" (valueChange)="setStateFilter($event)">
            <option value="active">فعال</option><option value="all">همه</option><option value="inactive">غیرفعال</option>
          </app-select>
        </div>
        @if (loading()) {
          <app-loading-state message="در حال دریافت حساب‌های کارکنان…" size="small" align="start" />
        } @else if (!accounts().length) {
          <app-empty-state title="هنوز حساب کارمندی ساخته نشده است"
            message="می‌توانید یک حساب بسازید یا از دعوت ایمیلی استفاده کنید."
            symbol="♙" compact />
        } @else if (!filteredAccounts().length) {
          <app-empty-state title="حسابی پیدا نشد"
            message="عبارت جست‌وجو یا وضعیت حساب را تغییر دهید."
            symbol="⌕" compact />
        } @else {
          <div class="staff-master-detail">
            <div class="account-list" aria-label="فهرست حساب‌های کارکنان">
              @for (account of visibleAccounts(); track account.id) {
                <article class="account-row" [class.inactive]="!account.active"
                  [class.selected]="selectedAccount()?.id === account.id">
                  <button type="button" class="account-select"
                    [attr.aria-pressed]="selectedAccount()?.id === account.id"
                    (click)="selectAccount(account)">
                    <span class="identity"><strong>{{account.displayName}}</strong><small dir="ltr">{{account.username}}</small>
                      @if (account.email) { <small dir="ltr">{{account.email}}</small> }
                    </span>
                    <span class="role" [class.role-admin]="account.role === 'ADMIN'">{{account.role === 'ADMIN' ? 'مدیر سیستم' : 'کتابدار'}}</span>
                    <span class="state" [class.off]="!account.active">{{account.active ? 'فعال' : 'غیرفعال'}}</span>
                  </button>
                  <div class="row-actions">
                    <app-button type="button" variant="secondary" size="small"
                      [disabled]="accountBusyId() !== null" (pressed)="edit(account)">ویرایش</app-button>
                    @if (account.username.toLowerCase() !== (currentUsername() ?? '').toLowerCase()) {
                      @if (account.active) {
                        <app-button type="button" variant="danger" size="small"
                          [disabled]="accountBusyId() !== null" [loading]="accountBusyId() === account.id"
                          (pressed)="deactivate(account)">غیرفعال‌سازی</app-button>
                      } @else {
                        <app-button type="button" variant="secondary" size="small"
                          [disabled]="accountBusyId() !== null" [loading]="accountBusyId() === account.id"
                          (pressed)="reactivate(account)">فعال‌سازی</app-button>
                      }
                    }
                  </div>
                </article>
              }
            </div>
            <aside class="account-detail panel" aria-labelledby="selectedAccountHeading">
              @if (selectedAccount(); as account) {
                <div class="detail-heading">
                  <div><p class="eyebrow">جزئیات حساب</p><h3 id="selectedAccountHeading">{{account.displayName}}</h3></div>
                  <span class="state" [class.off]="!account.active">{{account.active ? 'فعال' : 'غیرفعال'}}</span>
                </div>
                <dl class="account-detail-fields">
                  <div><dt>نام کاربری</dt><dd dir="ltr">{{account.username}}</dd></div>
                  <div><dt>ایمیل</dt><dd dir="ltr">{{account.email || 'ثبت نشده'}}</dd></div>
                  <div><dt>نقش</dt><dd>{{account.role === 'ADMIN' ? 'مدیر سیستم' : 'کتابدار'}}</dd></div>
                  <div><dt>تاریخ ایجاد</dt><dd>{{formatAccountDate(account.createdAt)}}</dd></div>
                  <div><dt>آخرین به‌روزرسانی</dt><dd>{{formatAccountDate(account.updatedAt)}}</dd></div>
                </dl>
                <div class="detail-note">
                  <strong>اطلاعات امنیتی تکمیلی در دسترس نیست</strong>
                  <p>قرارداد فعلی حساب کارکنان، زمان آخرین ورود و وضعیت احراز هویت دومرحله‌ای را ارائه نمی‌کند؛ این موارد در این صفحه حدس زده نمی‌شوند.</p>
                </div>
                <div class="row-actions">
                  <app-button type="button" variant="secondary" [disabled]="accountBusyId() !== null"
                    (pressed)="edit(account)">ویرایش حساب</app-button>
                  @if (account.username.toLowerCase() !== (currentUsername() ?? '').toLowerCase()) {
                    @if (account.active) {
                      <app-button type="button" variant="danger" [disabled]="accountBusyId() !== null"
                        [loading]="accountBusyId() === account.id" (pressed)="deactivate(account)">غیرفعال‌سازی</app-button>
                    } @else {
                      <app-button type="button" variant="secondary" [disabled]="accountBusyId() !== null"
                        [loading]="accountBusyId() === account.id" (pressed)="reactivate(account)">فعال‌سازی</app-button>
                    }
                  }
                </div>
              } @else {
                <app-empty-state title="حسابی انتخاب نشده است"
                  message="برای مشاهدهٔ جزئیات، یک حساب را از فهرست انتخاب کنید."
                  symbol="♙" compact />
              }
            </aside>
          </div>
          <app-pagination [currentPage]="page()" [totalPages]="totalPages()"
            [disabled]="loading()" label="صفحه‌بندی حساب‌های کارکنان"
            (pageChange)="setPage($event)" />
        }
      </section>
    </main>
  `,
  styles: [`
    .staff-master-detail{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(280px,.8fr);gap:16px;align-items:start;margin-top:18px}
    .account-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center;padding:12px;border:1px solid var(--app-light-border-color);border-radius:12px;background:var(--app-surface)}
    .account-row.selected{border-color:var(--app-brand-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--app-brand-primary) 16%,transparent)}
    .account-select{display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0;min-height:44px;padding:4px;border:0;background:transparent;color:inherit;text-align:start}
    .account-select:focus-visible{outline:3px solid var(--app-brand-link);outline-offset:3px;border-radius:8px}
    .account-select .identity{display:grid;min-width:0;gap:3px}.account-select .identity strong{font-size:.93rem}.account-select .identity small{color:var(--app-text-muted);overflow-wrap:anywhere}
    .account-detail{position:sticky;top:1rem;margin:0}
    .detail-heading{display:flex;justify-content:space-between;align-items:start;gap:10px;margin-bottom:1rem}
    .detail-heading h3{margin:0;font-size:1.1rem}.detail-heading .eyebrow{margin:0 0 .25rem}
    .account-detail-fields{display:grid;gap:.65rem;margin:0}
    .account-detail-fields>div{display:grid;grid-template-columns:minmax(100px,.55fr) minmax(0,1fr);gap:10px;padding:.65rem 0;border-bottom:1px solid var(--app-light-border-color)}
    .account-detail-fields dt{color:var(--app-text-muted);font-size:.83rem}.account-detail-fields dd{margin:0;font-weight:650;overflow-wrap:anywhere}
    .detail-note{margin-top:1rem;padding:.8rem;border:1px solid var(--app-light-border-color);border-radius:.7rem;background:var(--app-light-bg-secondary)}
    .detail-note p{margin:.35rem 0 0;color:var(--app-text-muted);font-size:.82rem;line-height:1.7}
    .role-admin{border-color:var(--app-brand-primary);color:var(--app-brand-link)}
    .page-nav-spacer{min-width:0}
    .effective-permissions{margin-top:1rem;padding:1rem;border:1px solid var(--app-light-border-color);border-radius:.75rem;background:var(--app-light-bg-secondary)}
    .effective-permissions h3{margin:0 0 .5rem;font-size:1rem}
    .effective-permissions ul{margin:0;padding-inline-start:1.25rem;line-height:1.9}
    .effective-permissions code{font-size:.85em;color:var(--app-light-text-secondary)}
    :host{display:block}.staff-page{max-width:1120px;margin:0 auto;padding:clamp(18px,3vw,40px);color:var(--app-brand-text)}
    .page-heading{display:flex;justify-content:space-between;align-items:center;margin-bottom:20px}.page-heading h1{margin:0;font-size:clamp(1.45rem,2.2vw,2rem)}
    .page-heading p{margin:8px 0 0;color:var(--app-text-muted)}.eyebrow{color:var(--app-brand-text)!important;font-weight:700;font-size:.85rem}
    .panel{background:var(--app-surface);border:1px solid var(--app-light-border-color);border-radius:16px;padding:clamp(16px,2.5vw,26px);margin:18px 0;box-shadow:0 8px 28px rgb(var(--app-brand-primary-rgb) / 0.06)}
    h2{font-size:1.15rem;margin:0 0 18px}.account-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
    label{display:grid;gap:7px;font-weight:650;font-size:.92rem}input,select{width:100%;min-height:44px;padding:9px 12px;border:1px solid var(--app-light-border-color);border-radius:9px;background:var(--app-surface);color:var(--app-brand-text);font:inherit}
    input:focus-visible,select:focus-visible,button:focus-visible{outline:3px solid var(--app-success-text);outline-offset:2px}.form-actions{display:flex;gap:10px;align-items:center}
    button{min-height:40px;border:0;border-radius:9px;padding:9px 15px;font:inherit;font-weight:700;cursor:pointer}.primary{background:var(--app-brand-primary);color:var(--app-on-brand);margin-top: 1.9rem;}.secondary{background:var(--app-success-bg);color:var(--app-brand-text)}.danger{background:var(--app-danger-bg);color:var(--app-danger-text)}
    button:disabled{opacity:.6;cursor:wait}.help,.empty{color:var(--app-text-muted);font-size:.9rem;margin:14px 0 0}.username{align-self:center;color:var(--app-text-muted)}
    .section-heading{display:flex;justify-content:space-between;align-items:center}.section-heading h2{margin-bottom:0}.account-list{display:grid;gap:10px;margin-top:18px}
    .list-filters{display:grid;grid-template-columns:minmax(180px,1fr) minmax(150px,.45fr);gap:8px 14px;align-items:center;margin-top:18px}.list-filters label{font-size:.88rem}.list-filters input,.list-filters select{min-height:42px}
    .account-row{display:grid;grid-template-columns:minmax(160px,1fr) auto auto auto;gap:16px;align-items:center;padding:14px;border:1px solid var(--app-brand-300);border-radius:12px}
    .account-row.inactive{background:var(--app-page-bg);color:var(--app-text-muted)}.identity h3{margin:0;font-size:1rem}.identity p{margin:5px 0 0;color:var(--app-text-muted);text-align:left;font-size:.9rem}.role,.state{white-space:nowrap}.state{padding:5px 10px;border-radius:99px;background:var(--app-success-bg);color:var(--app-brand-text);font-size:.85rem}.state.off{background:var(--app-page-bg);color:var(--app-text-muted)}.row-actions{display:flex;gap:8px}.notice,.error{padding:12px 15px;border-radius:10px}.notice{background:var(--app-success-bg);color:var(--app-success-text)}.error{background:var(--app-danger-bg);color:var(--app-danger-text)}
    @media(max-width:720px){.account-form,.list-filters{grid-template-columns:1fr}.account-row{grid-template-columns:1fr auto;gap:10px}.identity{grid-column:1}.role{grid-column:1}.state{grid-column:2;grid-row:1}.row-actions{grid-column:1/-1;flex-wrap:wrap}.row-actions button{flex:1}}

    /* Final overrides for the new master/detail layout. */
    .account-row{grid-template-columns:minmax(0,1fr) auto;align-items:start}
    .account-row.selected{border-color:var(--app-brand-primary)}
    .row-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
    .account-detail{position:sticky;top:1rem;margin:0}
    .account-detail .row-actions{margin-top:1rem}
    .account-list{display:grid;gap:10px;align-content:start}
    @media(max-width:900px){.staff-master-detail{grid-template-columns:1fr}.account-detail{position:static}}
    @media(max-width:720px){.account-row{grid-template-columns:1fr}.account-select{align-items:flex-start;flex-wrap:wrap}.account-row .row-actions{grid-column:1/-1}.account-detail-fields>div{grid-template-columns:1fr;gap:3px}}

  `],
})
export class StaffAccountsComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private loadRequestId = 0;
  private readonly service = inject(StaffAccountService);
  private readonly auth = inject(AuthService);
  private readonly confirmation = inject(ConfirmationService);
  readonly accounts = signal<StaffAccount[]>([]);
  readonly query = signal('');
  readonly stateFilter = signal<'all' | 'active' | 'inactive'>('active');
  readonly filteredAccounts = computed(() => {
    const query = this.query().trim().toLocaleLowerCase();
    return this.accounts().filter(account => {
      const matchesQuery = !query || [account.displayName, account.username, account.email ?? '']
        .some(value => value.toLocaleLowerCase().includes(query));
      const matchesState = this.stateFilter() === 'all'
        || (this.stateFilter() === 'active' ? account.active : !account.active);
      return matchesQuery && matchesState;
    });
  });
  readonly page = signal(0);
  readonly pageSize = 10;
  readonly selectedAccount = signal<StaffAccount | null>(null);
  readonly accountBusyId = signal<number | null>(null);

  setQuery(value: string): void {
    this.query.set(value);
    this.page.set(0);
    this.syncSelectionToVisiblePage();
  }

  setStateFilter(value: string): void {
    if (value !== 'all' && value !== 'active' && value !== 'inactive') return;
    this.stateFilter.set(value);
    this.page.set(0);
    this.syncSelectionToVisiblePage();
  }

  private syncSelectionToVisiblePage(): void {
    const visible = this.visibleAccounts();
    if (!visible.some(account => account.id === this.selectedAccount()?.id)) {
      this.selectedAccount.set(visible[0] ?? null);
    }
  }
  totalPages(): number { return Math.ceil(this.filteredAccounts().length / this.pageSize); }
  visibleAccounts(): StaffAccount[] {
    const start = this.page() * this.pageSize;
    return this.filteredAccounts().slice(start, start + this.pageSize);
  }
  setPage(page: number): void {
    if (!Number.isSafeInteger(page) || page < 0 || page >= this.totalPages()) return;
    this.page.set(page);
    this.syncSelectionToVisiblePage();
  }
  selectAccount(account: StaffAccount): void { this.selectedAccount.set(account); }
  formatAccountDate(value: string): string {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return 'تاریخ نامعتبر';
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' }).format(date);
  }
  readonly editing = signal<StaffAccount | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly currentUsername = this.auth.username;
  draft = this.emptyDraft();
  /** Signal mirror of draft.role so the permissions preview re-renders under OnPush (row 163). */
  readonly draftRole = signal<StaffRole>(this.draft.role);

  ngOnInit(): void { this.load(); }

  effectivePermissions(role: StaffRole): readonly Permission[] {
    return permissionsForRole(role);
  }

  permissionLabel(permission: Permission): string {
    return labelForPermission(permission);
  }

  load(): void {
    const requestId = ++this.loadRequestId;
    this.loading.set(true); this.error.set(null);
    this.service.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: accounts => {
        if (requestId !== this.loadRequestId) return;
        this.accounts.set(accounts);
        const selectedId = this.selectedAccount()?.id;
        this.page.set(Math.min(this.page(), Math.max(0, Math.ceil(this.filteredAccounts().length / this.pageSize) - 1)));
        const visible = this.visibleAccounts();
        this.selectedAccount.set(visible.find(account => account.id === selectedId) ?? visible[0] ?? null);
        this.loading.set(false);
      },
      error: () => {
        if (requestId !== this.loadRequestId) return;
        this.error.set('دریافت حساب‌های کارکنان ممکن نشد.');
        this.loading.set(false);
      },
    });
  }

  /** Row 86: send a short-lived, one-time invitation link through the configured mail provider. */
  readonly staffRoleOptions: RadioOption[] = [
    { value: 'LIBRARIAN', label: 'کتابدار', description: 'مدیریت گردش امانت و عملیات کتابخانه' },
    { value: 'ADMIN', label: 'مدیر سیستم', description: 'دسترسی مدیریتی بر اساس سیاست سرور' },
  ];
  readonly inviteDraft = { email: '', role: 'LIBRARIAN' as StaffRole };
  readonly inviting = signal(false);
  readonly invitationSent = signal<string | null>(null);
  invite(): void {
    if (this.inviting()) return;
    this.inviting.set(true); this.error.set(null); this.notice.set(null); this.invitationSent.set(null);
    this.service.invite(this.inviteDraft.email.trim(), this.inviteDraft.role).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.inviting.set(false);
        if (response.success !== true) {
          this.error.set(response.message ?? 'ارسال دعوت تأیید نشد؛ وضعیت را بررسی کنید.');
          return;
        }
        this.invitationSent.set(response.message ?? 'در صورت معتبر بودن نشانی، دعوت‌نامه به ایمیل کارمند ارسال شد.');
        this.inviteDraft.email = '';
      },
      error: (failure: unknown) => {
        this.inviting.set(false);
        this.error.set(failure instanceof HttpErrorResponse && failure.status === 503
          ? 'ارسال دعوت ممکن نیست؛ سرویس ایمیل هنوز پیکربندی نشده است.'
          : failure instanceof HttpErrorResponse && failure.status === 429
            ? 'برای این ایمیل به‌تازگی دعوت ارسال شده است؛ کمی بعد دوباره تلاش کنید.'
            : 'ارسال دعوت انجام نشد؛ نشانی ایمیل و اتصال را بررسی کنید.');
      },
    });
  }

  save(): void {
    if (this.saving()) return;
    this.saving.set(true); this.error.set(null); this.notice.set(null);
    const selected = this.editing();
    const request = selected
      ? this.service.update(selected.id, { displayName: this.draft.displayName.trim(), email: this.draft.email.trim(), role: this.draft.role, password: this.draft.password || null })
      : this.service.create({ username: this.draft.username.trim(), displayName: this.draft.displayName.trim(), email: this.draft.email.trim(), password: this.draft.password, role: this.draft.role });
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.saving.set(false); this.notice.set(selected ? 'تغییرات حساب ذخیره شد.' : 'حساب کارمند ساخته شد.'); this.cancelEdit(); this.load(); },
      error: (error: unknown) => { this.saving.set(false); this.error.set(error instanceof HttpErrorResponse && error.status === 409 ? 'این نام کاربری قبلاً استفاده شده است.' : 'ذخیرهٔ حساب انجام نشد؛ اطلاعات را بررسی و دوباره تلاش کنید.'); },
    });
  }

  edit(account: StaffAccount): void {
    if (this.accountBusyId() !== null) return;
    this.selectedAccount.set(account);
    this.editing.set(account);
    this.draft = { username: account.username, displayName: account.displayName, email: account.email ?? '', password: '', role: account.role };
    this.draftRole.set(account.role);
    this.notice.set(null); this.error.set(null);
  }

  cancelEdit(): void { this.editing.set(null); this.draft = this.emptyDraft(); this.draftRole.set(this.draft.role); }

  async deactivate(account: StaffAccount): Promise<void> {
    if (this.accountBusyId() !== null || !account.active) return;
    this.accountBusyId.set(account.id);
    this.error.set(null);
    let accepted = false;
    try {
      accepted = await this.confirmation.confirm({
        title: 'غیرفعال‌سازی حساب کارکنان',
        message: `دسترسی «${account.displayName}» غیرفعال شود؟ سوابق و اطلاعات حساب حذف نمی‌شوند.`,
        confirmLabel: 'غیرفعال‌سازی',
        cancelLabel: 'انصراف',
      });
    } catch {
      this.accountBusyId.set(null);
      this.error.set('نمایش پنجرهٔ تأیید غیرفعال‌سازی ممکن نشد.');
      return;
    }
    if (!accepted || this.destroyRef.destroyed) {
      this.accountBusyId.set(null);
      return;
    }
    this.service.deactivate(account.id).pipe(
      finalize(() => this.accountBusyId.set(null)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => {
        this.notice.set('حساب غیرفعال شد؛ سوابق آن حفظ شده است.');
        this.load();
      },
      error: () => this.error.set('غیرفعال‌سازی حساب انجام نشد؛ فهرست را بازخوانی و وضعیت را بررسی کنید.'),
    });
  }

  reactivate(account: StaffAccount): void {
    if (this.accountBusyId() !== null || account.active) return;
    this.accountBusyId.set(account.id);
    this.error.set(null);
    this.service.reactivate(account.id).pipe(finalize(() => this.accountBusyId.set(null)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.notice.set('حساب دوباره فعال شد.');
        this.load();
      },
      error: () => this.error.set('فعال‌سازی حساب انجام نشد؛ فهرست را بازخوانی و وضعیت را بررسی کنید.'),
    });
  }

  private emptyDraft(): { username: string; displayName: string; email: string; password: string; role: StaffRole } {
    return { username: '', displayName: '', email: '', password: '', role: 'LIBRARIAN' };
  }
}
