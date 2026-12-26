import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LIBRARY_INFO } from '../../core/config/library-info';
import { PublicNavComponent } from '../../shared/component/public-nav/public-nav.component';

export type StaticPageKey = 'about' | 'hours' | 'contact' | 'rules' | 'faq' | 'privacy' | 'accessibility';

const TITLES: Record<StaticPageKey, string> = {
  about: 'دربارهٔ کتابخانه',
  hours: 'ساعات کاری و تماس',
  contact: 'تماس با کتابخانه',
  rules: 'قوانین استفاده',
  faq: 'پرسش‌های متداول',
  privacy: 'حریم خصوصی و کوکی‌ها',
  accessibility: 'بیانیهٔ دسترس‌پذیری',
};

/** Informational public pages (row 81): about, hours, contact, rules, FAQ, plus the privacy and accessibility statements (rows 28, 132). */
@Component({
  selector: 'app-static-pages',
  imports: [RouterLink, PublicNavComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-public-nav />
    <main class="static-page">
      <h1>{{ title() }}</h1>
      @switch (page()) {
        @case ('about') {
          <p>{{ info.name }} با هدف دسترسی همگانی به کتاب و مطالعه فعالیت می‌کند. در این سامانه می‌توانید فهرست کتاب‌ها را جست‌وجو کنید، کتاب رزرو کنید و وضعیت امانت‌ها و جریمه‌های خود را ببینید.</p>
          <p>برای استفاده از خدمات امانت و رزرو، ابتدا در <a routerLink="/register">صفحهٔ عضویت</a> حساب بسازید یا وارد حساب خود شوید.</p>
        }
        @case ('hours') {
          <h2>ساعات کاری</h2>
          <table class="hours-table">
            <caption>ساعات کاری هفتگی کتابخانه</caption>
            @for (row of info.hours; track row.days) {
              <tr><th scope="row">{{ row.days }}</th><td>{{ row.value }}</td></tr>
            }
          </table>
          <p>در تعطیلات رسمی، کتابخانه تعطیل است؛ مهلت بازگشت کتاب‌ها در این روزها طبق تقویم تعطیلات سامانه محاسبه می‌شود.</p>
          <h2>تماس</h2>
          <p>نشانی: {{ info.address }}<br>تلفن: <a [attr.href]="'tel:' + info.phoneHref">{{ info.phoneDisplay }}</a><br>ایمیل: <a [attr.href]="'mailto:' + info.email">{{ info.email }}</a></p>
        }
        @case ('contact') {
          <p>نشانی: {{ info.address }}</p>
          <p>تلفن: <a [attr.href]="'tel:' + info.phoneHref">{{ info.phoneDisplay }}</a></p>
          <p>ایمیل: <a [attr.href]="'mailto:' + info.email">{{ info.email }}</a></p>
          <p>اعضای واردشده می‌توانند از <a routerLink="/messages">پیام‌های حساب کاربری</a> نیز با کتابخانه در تماس باشند.</p>
          <h2>ساعات کاری</h2>
          <ul>
            @for (row of info.hours; track row.days) { <li>{{ row.days }}: {{ row.value }}</li> }
          </ul>
        }
        @case ('rules') {
          <h2>عضویت و امانت</h2>
          <ul>
            <li>برای امانت گرفتن و رزرو کتاب، عضویت معتبر لازم است.</li>
            <li>مهلت بازگشت هر کتاب در رسید امانت و در حساب کاربری شما نمایش داده می‌شود؛ تمدید از بخش امانت‌های حساب انجام می‌شود.</li>
            <li>تأخیر در بازگشت ممکن است جریمهٔ دیرکرد داشته باشد؛ مبلغ و وضعیت آن در حساب کاربری و رسید پرداخت قابل پیگیری است.</li>
          </ul>
          <h2>رزرو</h2>
          <ul>
            <li>رزرو کتاب برای برداشتن در بازهٔ مشخص‌شده در حساب کاربری ثبت می‌شود.</li>
            <li>در صورت برنگشتن کتاب در موعد، نوبت رزرو به نفر بعدی می‌رسد.</li>
          </ul>
          <h2>حریم خصوصی</h2>
          <p>اطلاعات حساب شما فقط برای ارائهٔ خدمات کتابخانه استفاده می‌شود؛ جزئیات در <a routerLink="/privacy">صفحهٔ حریم خصوصی</a> آمده است.</p>
        }
        @case ('faq') {
          <h2>چگونه کتاب جست‌وجو کنم؟</h2>
          <p>از <a routerLink="/catalog">فهرست کتاب‌ها</a> می‌توانید بر اساس عنوان، نویسنده یا شابک جست‌وجو کنید و نتیجه‌ها را مرتب‌سازی یا بر اساس موضوع پالایش کنید.</p>
          <h2>چگونه کتاب رزرو کنم؟</h2>
          <p>وارد حساب شوید، صفحهٔ جزئیات کتاب را باز کنید و دکمهٔ رزرو را بزنید. وضعیت رزرو در حساب کاربری نمایش داده می‌شود.</p>
          <h2>جریمهٔ دیرکرد چگونه پرداخت می‌شود؟</h2>
          <p>مبلغ و وضعیت جریمه‌ها در حساب کاربری مشخص است؛ پرداخت و دریافت رسید از همان بخش انجام می‌شود.</p>
          <h2>رمز عبورم را فراموش کرده‌ام</h2>
          <p>از <a routerLink="/forgot-password">بازیابی گذرواژه</a> برای دریافت کد یک‌بارمصرف استفاده کنید.</p>
          <h2>ساعات کاری کتابخانه چیست؟</h2>
          <p>برنامهٔ هفتگی در <a routerLink="/hours">صفحهٔ ساعات کاری</a> آمده است.</p>
        }
        @case ('privacy') {
          <h2>چه داده‌ای ذخیره می‌شود؟</h2>
          <p>برای ساخت حساب و ارائهٔ خدمات، اطلاعاتی مانند نام، ایمیل، شمارهٔ تماس و سوابق امانت و رزرو در سرور کتابخانه نگهداری می‌شود و برای تبلیغات یا فروش به اشخاص ثالث واگذار نمی‌شود.</p>
          <h2>کوکی و حافظهٔ مرورگر</h2>
          <p>این سامانه کوکی ردیابی تبلیغاتی ندارد. در مرورگر شما فقط تنظیمات نمایشی (پوسته، اندازهٔ متن، کنتراست)، انتخاب دوربین، توکن ورود و رضایت کوکی ذخیره می‌شود. با پاک‌کردن دادهٔ مرورگر می‌توانید آن‌ها را حذف کنید.</p>
          <h2>انتخاب شما</h2>
          <p>بنر رضایت کوکی هنگام نخستین بازدید نمایش داده می‌شود و انتخاب شما در همین مرورگر ثبت می‌شود. از پیوند «تنظیمات کوکی» در پاصفحه می‌توانید هر زمان آن را تغییر دهید.</p>
          <h2>تماس دربارهٔ حریم خصوصی</h2>
          <p>برای پرسش دربارهٔ داده‌هایتان با ایمیل <a [attr.href]="'mailto:' + info.email">{{ info.email }}</a> در تماس باشید.</p>
        }
        @case ('accessibility') {
          <h2>تعهد دسترس‌پذیری</h2>
          <p>هدف ما این است که فهرست کتاب‌ها و خدمات حساب کاربری برای همهٔ کاربران، از جمله کاربران صفحه‌خوان و صفحه‌کلید، قابل استفاده باشد.</p>
          <h2>امکانات موجود</h2>
          <ul>
            <li>پیوند «پرش به محتوای اصلی» و ساختار معنایی تیترها در همهٔ صفحه‌ها</li>
            <li>تنظیم اندازهٔ متن، کنتراست بیشتر و حالت خواناتر در بخش «تنظیمات نمایش و دسترس‌پذیری» پایین هر صفحه</li>
            <li>پشتیبانی از تم روشن و تیره و حالت‌های کنتراست بالا و رنگ‌های اجباری سیستم‌عامل</li>
            <li>هدف لمسی دست‌کم ۴۴ پیکسل برای کنترل‌های اصلی و میان‌بر صفحه‌کلید برای جست‌وجوی سراسری</li>
            <li>اعلام زندهٔ تغییر مسیر و پیام‌های عملیاتی برای صفحه‌خوان‌ها</li>
          </ul>
          <p>اگر در استفاده از بخشی از سامانه با فناوری کمکی خود مشکل دارید، از طریق <a routerLink="/contact">صفحهٔ تماس</a> اطلاع دهید تا بررسی کنیم.</p>
        }
      }
    </main>
  `,
  styles: [`
    .static-page { max-width: 52rem; margin: 0 auto; padding: 2rem 1rem 4rem; line-height: 2; }
    .static-page h1 { font-size: var(--app-font-size-2xl, 1.75rem); }
    .static-page h2 { font-size: var(--app-font-size-xl, 1.35rem); margin-top: 1.75rem; }
    .static-page a { color: var(--app-brand-link); }
    .hours-table { border-collapse: collapse; width: 100%; max-width: 26rem; }
    .hours-table caption { text-align: start; font-weight: 700; padding-bottom: .5rem; }
    .hours-table th, .hours-table td { border: 1px solid var(--app-light-border-color); padding: .5rem .75rem; text-align: start; }
    .hours-table th { background: var(--app-light-bg-tertiary); }
  `],
})
export class StaticPagesComponent {
  readonly info = LIBRARY_INFO;
  private readonly route = inject(ActivatedRoute);
  readonly page = computed<StaticPageKey>(() => {
    const raw = this.route.snapshot.data['staticPage'];
    return raw === 'hours' || raw === 'contact' || raw === 'rules' || raw === 'faq' || raw === 'privacy' || raw === 'accessibility' ? raw : 'about';
  });
  readonly title = computed(() => TITLES[this.page()]);
}
