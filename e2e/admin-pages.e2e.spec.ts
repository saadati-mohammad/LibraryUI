import { expect, test, type Page } from '@playwright/test';

/**
 * Row 185 — isolated-browser coverage of the four management pages:
 * theme (data-theme switches and persists across the pages), keyboard
 * (Tab reaches an interactive control on every page) and rendering of
 * each branded heading. Contract/status-code behaviour is covered by the
 * four component unit specs (401/403/404/409, validation, race).
 */

async function loginAdmin(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('نام کاربری').fill('admin');
  await page.getByRole('textbox', { name: 'رمز عبور' }).fill('admin');
  await page.getByRole('button', { name: 'ورود' }).click();
  await expect(page).toHaveURL(/\/book/, { timeout: 15_000 });
}

const ADMIN_PAGES = [
  { path: '/membership-plans', heading: 'طرح‌های عضویت' },
  { path: '/settings', heading: 'تنظیمات سامانه' },
  { path: '/audit', heading: 'رویدادهای ممیزی' },
  { path: '/person/1/summary', heading: 'خلاصه عضو' },
] as const;

test('four management pages: headings, keyboard reach and theme persistence', async ({ page }) => {
  await loginAdmin(page);

  for (const target of ADMIN_PAGES) {
    await page.goto(target.path);
    await expect(page.getByRole('heading', { level: 1, name: target.heading })).toBeVisible();

    // Keyboard: the first Tab press must land on an interactive control.
    await page.keyboard.press('Tab');
    const activeTag = await page.evaluate(() => document.activeElement?.tagName ?? '');
    expect(
      ['BUTTON', 'A', 'INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag),
      `Tab on ${target.path} should focus a control, focused <${activeTag}>`,
    ).toBe(true);
  }

  // Theme: switch to dark on one page and verify it persists on the others.
  await page.goto('/settings');
  await page.locator('button.theme-toggle').click();
  await page.getByRole('menuitem', { name: 'تیره' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  for (const target of ADMIN_PAGES) {
    await page.goto(target.path);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  }

  // Restore the default theme for any later test in this isolated context.
  await page.goto('/settings');
  await page.locator('button.theme-toggle').click();
  await page.getByRole('menuitem', { name: 'روشن' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});
