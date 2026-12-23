import { expect, test } from '@playwright/test';

/**
 * Checklist row 117 (navigation behaviour): the route progress bar, focus move
 * to the content `h1`, scroll restoration and the live-region announcement are
 * covered by unit tests; the remaining acceptance criterion is a browser
 * measurement of cumulative layout shift below 0.02 for user navigations.
 *
 * Sign-in and font loading happen before the accumulator starts so only
 * user-driven route changes are measured. Shifts within 500ms of a click are
 * excluded by the CLS specification itself; the drawer animates with
 * `transform`, which never contributes to layout shift.
 */
test('user navigations keep cumulative layout shift below 0.02', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('نام کاربری').fill('admin');
  await page.getByRole('textbox', { name: 'رمز عبور' }).fill('admin');
  await page.getByRole('button', { name: 'ورود' }).click();
  await expect(page).toHaveURL(/\/book/, { timeout: 15_000 });

  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => {
    const state = window as unknown as { __cls: number };
    state.__cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const shift = entry as PerformanceEntry & { hadRecentInput: boolean; value: number };
        if (!shift.hadRecentInput) {
          state.__cls += shift.value;
        }
      }
    }).observe({ type: 'layout-shift', buffered: false });
  });

  const navigate = async (linkName: string, headingPattern: RegExp): Promise<void> => {
    await page.locator('#staff-nav-toggle').click();
    await page.locator('#staff-navigation').getByRole('link', { name: linkName }).click();
    await expect(page.getByRole('heading', { name: headingPattern })).toBeVisible();
  };

  await navigate('داشبورد', /داشبورد مدیریتی/);
  await navigate('امانت‌ها', /مدیریت امانت‌ها/);
  await navigate('جست‌وجو', /جست‌وجوی کارکنان/);
  await navigate('کتاب‌ها', /مدیریت کتاب‌ها/);

  // Let the observer flush the final entries before reading the total.
  await page.waitForTimeout(300);
  const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
  expect(cls, 'cumulative layout shift during user navigations').toBeLessThan(0.02);
});
