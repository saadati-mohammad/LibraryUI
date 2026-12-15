# ممیزی تطبیق قرارداد بک‌اند و فرانت‌اند

## دامنه، روش و حد اطمینان

- مبنای بک‌اند `libraryBk`، شاخه master در زمان دریافت: [`30c516e10bf6d2bcfdfc3360330bf11a1a5bb8e7`](https://github.com/saadati-mohammad/libraryBk/tree/30c516e10bf6d2bcfdfc3360330bf11a1a5bb8e7). مبنای فرانت: [`ad28d114f93142b32a92c5904bfbfb97f2c6fbbd`](https://github.com/saadati-mohammad/LibraryUI/tree/ad28d114f93142b32a92c5904bfbfb97f2c6fbbd).
- ابتدا ۴۵۱ فایل بک‌اند و سپس ۲۹۲ فایل tracked فرانت به‌صورت ماشینی، بایت‌به‌بایت خوانده و با مسیر، اندازه، تعداد خط و SHA-256 نمایه شدند: [نمایه بک‌اند](source-indexes/backend-30c516e.tsv)، [نمایه فرانت](source-indexes/frontend-ad28d11.tsv). ردیف سرستون ندارند؛ ستون‌ها به ترتیب مسیر نسبی، اندازه بایت، تعداد خط یا `binary` و SHA-256 هستند. نمایه فرانت به snapshot قبل از این سند و تغییر چک‌لیست اشاره دارد؛ فایل‌های نادیده‌گرفته‌شده، وابستگی‌های نصب‌شده و باینری‌های خارج از Git را شامل نمی‌شود.
- **نمایه‌سازی برابر با فهم یا بازبینی معنایی تک‌تک خطوط نیست.** نگاشت endpointها با جست‌وجوی ایستا و مرور مستقیم کنترلرهای اصلی، امنیت، سرویس‌های مالی و امانت/عضو، DTOهای مرتبط، مسیرها و سرویس‌ها/صفحات فرانت و چک‌لیست‌ها انجام شد. تمام ۷۴۳ فایل به‌صورت معنایی خط‌به‌خط بررسی مستقل نشده‌اند؛ هیچ ممیزی امنیتی یا صحت سرتاسری ادعا نمی‌شود. نام تست یا وجود endpoint اثبات کارکرد نیست. وضعیت هر مسیر که در جدول زیر «جزئی» است به معنی تأیید اجرایی نیست.
- تغییری در بک‌اند، دادهٔ production یا preview داده نشد؛ در این ممیزی تست یا اجرای برنامه انجام نشد. گزارش‌های CI ذکرشده شواهد موجود هستند. نسخهٔ استقرار Render و همسانی آن با SHA مرجع تأیید نشده است.
- چک‌لیست بک‌اند در همین SHA صریحاً می‌گوید برخی scaffoldهای تأییدنشده را هم «انجام‌شده» شمرده است. جدول زیر به **کد** تکیه دارد، نه آن تیک‌ها؛ مغایرت‌ها درخواست تغییر بک‌اند هستند، نه ادعای اصلاح آن.

## وضعیت انتشار و قرارداد مشترک

1. [CI مرج فرانت `ad28d11`](https://github.com/saadati-mohammad/LibraryUI/actions/runs/49480475349) شکست خورده: lint، typecheck و تست metadata موفق؛ **Unit tests شکست** و build و audit وابستگی اجرا نشدند. در job یکپارچگی، focused Playwright شکست خورد و desktop/mobile کامل اجرا نشد؛ annotation به `e2e/localized-controls.e2e.spec.ts` اشاره دارد. متن کامل خطای unit از دانلود log در این محیط به‌علت EOF در دسترس نبود؛ علت ریشه‌ای تأیید نشده است. [CI مرج پیشین `7b30dc3`](https://github.com/saadati-mohammad/LibraryUI/actions/runs/49385568446) موفق بود، اما به تغییرات بعدی تعمیم ندارد.
2. workflow فرانت هنوز بک‌اند `acf4ca5574178cbe87d3adfaacad7fb2b662b199` را در H2 پین می‌کند، نه `30c516e`؛ موفقیت قبلی آزمون تطبیق آخرین بک‌اند نیست. `vercel.json` همه previewها را به یک Render ثابت وصل می‌کند. تغییرات آزمایشی فقط در DB ایزوله مجازند.
3. مجوز سمت سرور: مسیرهای عمومی شامل احراز هویت منتخب، GET `/api/public/**`، phone-scanner مبتنی بر capability token و heartbeat دستگاه مبتنی بر token است؛ `/api/account/**` برای MEMBER، `/api/admin/**` برای ADMIN و گردش/کاتالوگ/گزارش برای ADMIN یا LIBRARIAN. باقی `/api/**` نیازمند کاربر واردشده است. guard مرورگر کنترل امنیت نیست. مسیر `POST /api/public/consent` برخلاف نام، مشمول public GET نیست و به احراز هویت می‌رسد.
4. خروجی یکدست نیست: `Page<T>` خام، آرایه، object/map، فایل باینری، HTML و `ApiResponse<T>` همگی وجود دارند؛ status، content-type، nullability و محدودیت صفحه باید برای هر endpoint جدا دیده شود. WebSocket روی SockJS/STOMP است و CONNECT به `Authorization: Bearer …` و SUBSCRIBE فقط `/topic/user/{username}` مجاز است.

## نقشهٔ پوشش و فاصله‌ها

«موجود» یعنی کد قابل ردیابی است؛ نه تأیید قابلیت یا کامل بودن. همه مسیرها تحت `/api` هستند مگر گفته شود.

| خانواده بک‌اند و عملیات واقعی | فرانت موجود / وضعیت | اقدام و مرز قرارداد |
|---|---|---|
| auth: login/register/forgot/reset | `auth.service`, login/register/password-recovery؛ جزئی | تأیید 401/403/429، انقضا و مدیریت حساب؛ ثبت‌نام با تنظیم سرور خاموش‌شدنی است. |
| email-verification issue/verify؛ staff-invitations invite/accept | `identity`; فقط verify/accept | issue توکن خام را برمی‌گرداند؛ دعوت هم فقط توکن را مصرف می‌کند و حساب یا رمز نمی‌سازد؛ تحویل امن و گردش واقعی هویت پیش‌نیاز است. |
| `auth/2fa/enroll/{personId}`, `verify/{personId}` | بدون UI | کنترلر مالکیت شناسه را بررسی نمی‌کند؛ login عامل دوم را مطالبه نمی‌کند. افزودن UI به‌عنوان محافظت ورود امن نیست. |
| `public/books`, cover, categories | `public-*`, service؛ جزئی | DTO شامل `copyCount` است ولی available/total نیست؛ صرف آن به معنای موجودبودن برای امانت نیست؛ facet و suggestion کامل نیست. |
| `account/me`, `account/profile`, loans, reservations, renew | `member-account`; جزئی | خواندن GET `/me` و ویرایش PATCH `/profile` (تلفن)؛ رزروهای عضو حداکثر ۵۰ مورد است؛ بدهی عضو endpoint اختصاصی ندارد. |
| `dashboard/summary` | dashboard/service | DTO تجمعی در کد متصل است؛ تفکیک آمار و خطا و تست دقیق snapshot جدید لازم است. |
| `book`/`editions`, cover, metadata | book/service | multipart، فیلتر و کاور متصل؛ restore در UI، داده‌های ساخت‌یافته، گزارش و provenance کامل نیست. |
| `works` و editions/items | works/service | اتصال و مدیریت اثر/نسخه در کد موجود؛ آزمون‌ها و حالت‌های خطا/ویرایش همزمان همچنان بازند. |
| `book-items`/`items`, barcode, create, status, delete, reconcile | book-items/service | تغییرات تک‌نسخه‌ای موجود؛ عملیات گروهی، تضمین بازگردانی نسخه و مسیرهای سیاست کامل نیست. |
| `catalog/authors`, publishers, subjects, contributors و book subjects | بدون فرم متصل | list/create و افزودن relation هستند؛ endpoint حذف رابطه، ادغام authority یا گردش کامل ویرایش در کنترلر دیده نمی‌شود. |
| `person` و picture، restore؛ `persons/{id}/summary` | person و member-summary؛ جزئی | summary حداکثر ۱۰ امانت، ۲۰ جریمه و برای شمارش رزرو از ۵۰ رزرو اخیر استفاده می‌کند؛ `blocked` حکم نهایی موتور امانت نیست. |
| `admin/membership-plans` GET/POST/PUT | membership-plans | API حذف یا تخصیص مستقیم ندارد؛ UI type متنی را به relation تبدیل نمی‌کند؛ سقف رزرو و امانت مسیر resolve متفاوت دارند و `finePerDay` مصرف خودکار آشکار ندارد. |
| `loan` GET/POST/return/renew | loan/service | idempotency اختیاری create موجود ولی check/save اتمیِ تضمین‌شده نیست؛ return/renew و پرداخت کلید ندارند. DTO renewalCount قابل نمایش است. |
| `loan/{id}/due-date`, `/status` POST | بدون اتصال | این عملیات مستقیماً وضعیت/تاریخ را عوض می‌کنند؛ کنترل انتقال، اثر بر نسخه، مجوز دقیق و audit actor باید قبل از UI ارزیابی شود. |
| reservations active/create/fulfill/cancel | reservation و account | GET active آرایه است، create کارکنان query-param می‌گیرد؛ فیلدهای queue/pickup در DTOهای کنونی وجود ندارند. |
| reservation suspend/resume/pickup-location | بدون اتصال | تغییر فیلد موجود است؛ به‌تنهایی اثبات اجرای تعلیق در کل الگوریتم صف یا نمایش وضعیت خواندنی نیست. |
| fines, pay, waive, payments, ledger | fines | پرداخت جزئی در کد بک‌اند موجود و `Fine` دارای version است؛ از دست رفتن پاسخ و همزمانی نیاز به تأیید؛ `FineService` سرویس ledger را inject کرده ولی در create/pay/waive از `append` استفاده نمی‌کند. |
| receipts loan/payment و batch labels | بدون UI | HTML رسید دادهٔ خام را concatenate می‌کند؛ هرگز در DOM یا پنجره same-origin اجرا نشود. labels داده را escape می‌کند ولی script چاپ دارد؛ سیاست ایمن و آزمون لازم است، PDF واقعی نیست. |
| inventory sessions/create/scan/close/report | inventory | گزارش فقط تعداد کل اسکن، شناخته/ناشناخته و لیست اسکن است؛ مغایرت، uniqueness، idempotency و اختلاف محل تضمین نشده‌اند. |
| `admin/batch/items/status`, location, labels | بدون UI | تغییر وضعیت و محل با حلقه ذخیره مستقیم؛ مجوز، تعداد نتایج، atomicity، انتقال مجاز و برگشت باید روشن شود. |
| `reports/summary`, circulation, overdue, fines/outstanding, never-borrowed, fines-summary, inventory-sessions | reports | overdue صفحه دارد؛ outstanding دو صفحه مستقل status را merge می‌کند، never-borrowed حداکثر ۵۰۰؛ fines-summary ماندهٔ همه جریمه‌ها از جمله waived را جمع می‌زند. خروجی CSV/Excel نیست. |
| `search?q,size` | search | فقط کتاب و شخص با حداکثر ۲۰ نتیجه هر نوع و best-effort است؛ امانت، بارکد، ranking و نتیجه بدون محدودیت عرضه نمی‌کند. |
| notifications list/count/read/read-all | notifications | principal-scoped؛ unread count و صفحه جدا درخواست می‌شوند و باید خطا/رقابت، page خالی و تست role بررسی شود. |
| notifications/preferences/{personId} GET/PUT | بدون UI | صرف احراز هویت است؛ کنترل مالکیت در خود کنترلر دیده نمی‌شود. ترجیحات هم اثبات ارسال SMS/push یا اعمال quiet hours نیست؛ قبل از ارائه برای عضو، backend ownership و delivery لازم است. |
| messages search/conversation/update/delete/mark-read؛ `/ws-chat` STOMP | بدون UI | API پیام از `ApiResponse` استفاده می‌کند؛ فقط sender می‌تواند edit/delete و recipient read کند؛ هویت از principal، نه payload؛ مجوز و reconnect و delivery باید آزمایش شوند. |
| v1/files upload/download/info/message/delete/stats | بدون UI | فایل پیوست نیازمند messageId و مشارکت است؛ پاسخ JSON envelope یا blob؛ URL و محتوای بارگذاری‌شده را قابل‌اعتماد ندانید. |
| input devices و input policies | input-devices و scanner؛ جزئی | ثبت، توکن، policy، audit و HID موجود؛ کنترل کامل سخت‌افزار و پرچم idempotency خاموش است. |
| `book/scanner-sessions`, `phone-scanner/sessions`, heartbeat | phone-scanner/service | pairing محدود به session؛ deviceId و token باید همزمان باشند؛ `submissionId`/تکرار پس از استقرار و با تست ایزوله. |
| `admin/settings`, `admin/audit-events` | settings و audit | تنظیمات متن آزاد و ممیزی best-effort است؛ audit فقط فیلتر entityType دارد، actor بعضی فراخوانی‌ها null است و خروجی/diff وجود ندارد. |
| `admin/roles`, `admin/role-permissions` | بدون ماتریس | فهرست نقش/مجوز و جدول ذخیره هست، اما `SecurityConfig` این جدول را در matcherها enforce نمی‌کند؛ UI نباید چنین وانمود کند. |
| `history/{entity}/{id}` | بدون تب | فقط revisionهای Envers برای انواع allowlist؛ قرارداد restore یا diff وجود ندارد. |
| `admin/branches` و `/{id}/locations` | بدون UI | list/create محدود، نه ویرایش/حذف یا انتقال میان شعب. |
| `admin/holidays` | بدون UI | list/create/delete وجود دارد؛ اعمال تقویم در محاسبه همه سررسیدها جداگانه باید اثبات شود. |
| `admin/acquisitions`، `serials`، `theses` | بدون UI | هرکدام list/create پایه دارند، نه workflow کامل سفارش/دریافت، شماره‌ها یا مخزن امن. |
| `admin/cash-fund` | بدون UI | باز/بسته/list؛ عملیات باز و بسته مستقیماً نام actor را از body می‌گیرند و به دفتر پرداخت یا جمع روزانه متصل بودن در کنترلر اثبات نشده است. |
| `admin/api-keys` | بدون UI | create کلید خام یک‌بار نشان می‌دهد، list/delete هستند؛ استفاده واقعی از key/scopes در authorization باید اثبات شود؛ secret در URL/لاگ/ذخیره مرورگر قرار نگیرد. |
| `admin/license`, `admin/demo-data` | بدون UI | license صرفاً status ساده است و الزاما enforcement نیست؛ seed داده را تغییر می‌دهد و حفاظت صرفاً admin است، نباید در production بدون گیت مجزا نمایش یابد. |
| `admin/privacy/export/{id}`, anonymize | بدون UI | خروجی raw entity و ۵۰ رزرو اخیر؛ کلاس با `@Transactional(readOnly=true)` حاشیه ریسک نوشتن دارد و پیش از عرضه باید رفتار، مجوز، حریم خصوصی و بازگشت‌ناپذیری بررسی شود. |
| `import/preview-token`, excel-import preview/commit | فرم اکسل موجود | صادرکننده UUID به‌تنهایی توکن را به فایل یا ثبت نهایی متصل نمی‌کند؛ atomic preview/confirm، idempotency و rollback ادعا نشوند. |
| `admin/migration-import/preview`, jobs | بدون UI | preview فایل ساده را خطی می‌شمارد، job را انجام‌شده ثبت می‌کند؛ تأیید کامل MARC/CSV، نگاشت یا commit واقعی از آن استنباط نشود. |
| `sync/batches` | بدون UI | `APPLIED` در کد placeholder و بدون اجرای تراکنش یا حل تعارض است؛ نباید موفقیت همگام‌سازی آفلاین نمایش داده شود. |
| `admin/migrations/loan-items/backfill` | بدون UI | mutation مدیریتی؛ ابتدا dry-run، backup، مجوز و گزارش قابل اتکا تعریف و روی محیط ایزوله بررسی شود. |

## یافته‌های چندبخشی و ارجاع کاری

- خطای payment/waive در `fines.component.ts`: handler خطا `error` را می‌نویسد و بلافاصله `load()` آن را پاک می‌کند؛ نتیجهٔ نامعلوم مالی ممکن است بدون هشدار مناسب بماند (ردیف ۱۶۷).
- `FineDto.outstandingAmount` برای waived هم `amount-paidAmount` است؛ `ExtendedReportsController.finesSummary` بدون فیلتر status همین مقدار را جمع می‌کند. فرانت نباید آن را معادل بدهی قابل وصول نمایش دهد (۱۶۸–۱۶۹).
- `PersonDto`، `ReservationDto` و `MemberReservationDto` همهٔ فیلدهای entity را ندارند؛ وجود ستون database به معنی امکان نمایش یا ویرایش در API نیست (۵۸–۶۰، ۷۱).
- نقش‌های `PredefinedRoles` بیشتر از نقش‌های واقعاً مجاز در matcherهای امنیت هستند؛ هیچ UI client-side جای آن کنترل را نمی‌گیرد (۱۶، ۱۲۸، ۱۷۶).
- فهرست‌های مرجع و entity-returning کنترلرها ممکن است pagination/validation یا مرز serialization مناسب نداشته باشند؛ به‌خصوص catalog و inventory را باید با داده واقعی ایزوله بررسی کرد، نه با فرض هم‌شکلی با DTO.

## برنامهٔ تأیید پیشنهادی

ابتدا CI قرمز را با علت مشخص رفع و بدون دستکاری assertion مجدداً اجرا کنید؛ سپس دو baseline مجزا (SHA پین‌شده فعلی و SHA جدید) روی H2/MySQL ایزوله و ماتریس role/negative/response-loss ایجاد شود. پس از آن روی sandbox، عملیات ریسک‌دار مالی/حریم خصوصی/چاپ/آفلاین، دسترس‌پذیری و مرور دستی اجرا شود. موفقیت در این فاز جایگزین شواهد staging، SMTP، سخت‌افزار و استقرار واقعی نیست.
