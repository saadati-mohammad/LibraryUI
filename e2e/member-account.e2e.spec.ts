import { expect, test, APIRequestContext } from '@playwright/test';
import { Buffer } from 'node:buffer';

async function createMultipart(
  request: APIRequestContext,
  path: string,
  partName: string,
  entity: Record<string, unknown>,
  token: string,
): Promise<Record<string, unknown>> {
  const response = await request.post(path, {
    headers: { Authorization: `Bearer ${token}` },
    multipart: {
      [partName]: {
        name: `${partName}.json`,
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(entity)),
      },
    },
  });
  expect(response.status()).toBe(201);
  return response.json();
}

function uniqueIsbn10(seed: string): string {
  const body = seed.replace(/\D/g, '').slice(-9).padStart(9, '0');
  const sum = [...body].reduce((total, digit, index) => total + Number(digit) * (10 - index), 0);
  const check = (11 - (sum % 11)) % 11;
  return `${body}${check === 10 ? 'X' : check}`;
}

test('member registers, reserves a real catalog title, manages the reservation, and is kept out of staff routes', async ({ page, request }) => {
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const title = `کتاب عضو ${suffix}`;

  await page.goto('/login');
  await page.getByLabel('نام کاربری').fill('admin');
  await page.getByRole('textbox', { name: 'رمز عبور' }).fill('admin');
  await page.getByRole('button', { name: 'ورود' }).click();
  await expect(page).toHaveURL(/\/book/);
  await page.getByRole('button', { name: 'افزودن کتاب جدید' }).click();
  await page.locator('#bookTitleForm').fill(title);
  await page.locator('#bookAuthorForm').fill('نویسنده عضو');
  await page.locator('#bookSubjectForm').fill('کتاب‌های اعضا');
  await page.locator('#bookIsbn10Form').fill('0-306-40615-2');
  await page.getByRole('button', { name: 'ذخیره کتاب' }).click();
  await expect(page.getByText(title, { exact: false }).first()).toBeVisible();
  await page.getByRole('button', { name: 'منوی کاربر' }).click();
  await page.getByRole('menuitem', { name: 'خروج' }).click();

  const nationalId = String(Math.floor(Math.random() * 10_000_000_000)).padStart(10, '0');
  const email = `member-${suffix}@example.test`;
  await page.goto('/register');
  await page.getByLabel('نام', { exact: true }).fill('عضو');
  await page.getByLabel('نام خانوادگی').fill('آزمایشی');
  await page.getByLabel('ایمیل').fill(email);
  await page.getByLabel('کد ملی').fill(nationalId);
  await page.locator('input[name="password"]').fill('member-test-password-41');
  await page.getByLabel('تکرار گذرواژه').fill('member-test-password-41');
  await page.getByRole('button', { name: 'ایجاد حساب' }).click();
  await expect(page).toHaveURL('/account', { timeout: 15_000 });
  await expect(page.getByRole('heading', { name: 'سلام، عضو' })).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();

  // Exercise pagination with a deterministic read-only response; this route never
  // mutates the backend or relies on a production account's actual loan history.
  const isLoansRequest = (url: URL) => url.pathname === '/api/account/loans';
  await page.route(isLoansRequest, async route => {
    const requestedPage = Number(new URL(route.request().url()).searchParams.get('page') ?? '0');
    await route.fulfill({ json: {
      content: [{ id: requestedPage + 1, title: requestedPage ? 'امانت صفحه دوم' : 'امانت صفحه اول', author: 'نویسنده', loanDate: '2026-01-01', dueDate: '2026-02-01', returnDate: null, status: 'ON_LOAN' }],
      number: requestedPage, totalPages: 2, totalElements: 26, size: 25,
    } });
  });
  await page.goto('/account');
  await expect(page.getByText('تعداد کل: 26')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'امانت صفحه اول' })).toBeVisible();
  await page.getByRole('button', { name: 'صفحهٔ بعدی' }).click();
  await expect(page.getByRole('heading', { name: 'امانت صفحه دوم' })).toBeVisible();
  await page.getByRole('button', { name: 'صفحهٔ قبلی' }).click();
  await expect(page.getByRole('heading', { name: 'امانت صفحه اول' })).toBeVisible();
  await page.unroute(isLoansRequest);

  // Real end-to-end renewal against the backend (checklist row 10): look up the
  // registered member's person by the known national id, lend a freshly created
  // book to them through the staff API, then renew it from the member UI.
  const adminLogin = await request.post('/api/auth/login', { data: { username: 'admin', password: 'admin' } });
  expect(adminLogin.ok()).toBe(true);
  const adminToken = ((await adminLogin.json()) as { token: string }).token;
  const personResponse = await request.get(`/api/person?nationalId=${nationalId}&page=0&size=10`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  expect(personResponse.ok()).toBe(true);
  const persons = (await personResponse.json()) as { content: Array<{ id: number }> };
  expect(persons.content.length).toBeGreaterThan(0);
  const personId = persons.content[0].id;
  const loanBook = await createMultipart(request, '/api/book', 'book', {
    title: `کتاب تمدید عضو ${suffix}`,
    author: 'نویسنده عضو',
    subject: 'کتاب‌های اعضا',
    isbn10: uniqueIsbn10(suffix),
    active: true,
  }, adminToken);
  const loanCreate = await request.post('/api/loan', {
    headers: { Authorization: `Bearer ${adminToken}` },
    data: { personId, bookId: loanBook['id'] },
  });
  expect(loanCreate.status()).toBe(201);

  await page.goto('/account');
  const loanArticle = page.getByRole('article').filter({ hasText: `کتاب تمدید عضو ${suffix}` });
  await expect(loanArticle).toBeVisible();
  await loanArticle.getByRole('button', { name: 'تمدید' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'امانت تمدید شد' })).toBeVisible();

  await page.goto(`/catalog?q=${encodeURIComponent(title)}`);
  await page.getByRole('link', { name: new RegExp(title) }).click();
  // The sticky mobile CTA renders a second copy of the same action; scope to the article.
  await page.getByRole('article').getByRole('button', { name: 'رزرو این کتاب' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'رزرو ثبت شد' })).toBeVisible();
  await page.goto('/account');
  const reservation = page.getByRole('article').filter({ hasText: title });
  await expect(reservation).toBeVisible();
  await reservation.getByRole('button', { name: 'لغو رزرو' }).click();
  // cancel() opens a confirmation dialog; accept it before asserting the toast.
  await page.getByRole('dialog').getByRole('button', { name: 'لغو رزرو' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'رزرو لغو شد' })).toBeVisible();

  await page.goto('/book');
  // staff-only route + member session → branded 403 page (checklist row 129).
  await expect(page).toHaveURL('/403');
  // Diagnostic split: first prove something rendered, then check the exact text —
  // a timeout on the second line then reports the actual heading (e.g. /500).
  const forbiddenHeading = page.locator('main h1');
  await expect(forbiddenHeading).toBeVisible();
  await expect(forbiddenHeading).toHaveText('دسترسی غیرمجاز');
  // The staff header is hidden on error pages — sign out from the member
  // account page, which carries its own logout control.
  await page.goto('/account');
  await page.getByRole('button', { name: 'خروج' }).click();
  // The member account page signs out to the public home with a cleared token.
  await expect(page).toHaveURL('/');
  const token = await page.evaluate(() => localStorage.getItem('library.auth.token'));
  expect(token).toBeFalsy();
  await page.goto('/account');
  await expect(page).toHaveURL(/\/login\?returnUrl=/);
});
