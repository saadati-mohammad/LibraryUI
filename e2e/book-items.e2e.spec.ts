import { expect, test } from '@playwright/test';

test('staff can retry, add, update and reconcile physical copies', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('نام کاربری').fill('admin');
  await page.getByRole('textbox', { name: 'رمز عبور' }).fill('admin');
  await page.getByRole('button', { name: 'ورود' }).click();
  await expect(page).toHaveURL(/\/book/);

  // All item reads/writes below are mocked. The only real server operation is login.
  const items: { id: number; bookId: number; bookTitle: string; barcode: string; status: string; active: boolean; locationCode: string | null; conditionNote: string | null }[] = [];
  let failOnce = true;
  await page.route('**/api/book/987654', route => route.fulfill({ json: { id: 987654, title: 'کتاب آزمایشی', author: 'نویسنده', active: true, copyCount: 2 } }));
  await page.route('**/api/book-items**', async route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() === 'GET' && path.endsWith('/book/987654')) {
      if (failOnce) { failOnce = false; await route.fulfill({ status: 500, json: {} }); return; }
      await route.fulfill({ json: items }); return;
    }
    if (req.method() === 'POST' && path === '/api/book-items') {
      const data = req.postDataJSON() as { barcode: string; locationCode?: string };
      items.push({ id: 11, bookId: 987654, bookTitle: 'کتاب آزمایشی', barcode: data.barcode, status: 'AVAILABLE', active: true, locationCode: data.locationCode ?? null, conditionNote: null });
      await route.fulfill({ status: 201, json: items[0] }); return;
    }
    if (req.method() === 'PATCH' && path === '/api/book-items/11/status') {
      items[0].status = (req.postDataJSON() as { status: string }).status;
      await route.fulfill({ json: items[0] }); return;
    }
    if (req.method() === 'POST' && path.endsWith('/book/987654/reconcile')) {
      items.push({ id: 12, bookId: 987654, bookTitle: 'کتاب آزمایشی', barcode: 'BK-987654-2', status: 'AVAILABLE', active: true, locationCode: null, conditionNote: null });
      await route.fulfill({ json: items }); return;
    }
    await route.abort();
  });
  await page.goto('/book/987654/items');
  await expect(page.getByRole('alert')).toContainText('دریافت کتاب یا نسخه‌ها انجام نشد');
  await page.getByRole('button', { name: 'تلاش دوباره' }).click();
  await expect(page.getByText('برای این کتاب نسخه‌ای ثبت نشده است.', { exact: false })).toBeVisible();
  await page.getByLabel('بارکد نسخه').fill('COPY-001');
  await page.getByLabel('محل نگهداری (اختیاری)').fill('A1');
  await page.getByRole('button', { name: 'ثبت نسخه' }).click();
  const row = page.getByRole('article').filter({ hasText: 'COPY-001' });
  await expect(row).toContainText('A1');
  await row.getByLabel('وضعیت جدید').selectOption('IN_REPAIR');
  await row.getByRole('button', { name: 'ثبت وضعیت' }).click();
  await expect(row).toContainText('در تعمیر');
  await page.getByRole('button', { name: 'تکمیل نسخه‌های کمبود' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'تکمیل نسخه‌ها' }).click();
  await expect(page.getByText('BK-987654-2')).toBeVisible();
});
