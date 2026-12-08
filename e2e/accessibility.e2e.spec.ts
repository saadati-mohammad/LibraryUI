import { test, expect, Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/**
 * Accessibility audit using axe-core against the real rendered pages. Every reported
 * violation fails the test so minor/moderate regressions are caught as well. Assumes the
 * backend is running on :8079 (proxied by the dev server).
 */
async function login(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('نام کاربری').fill('admin');
  await page.getByRole('textbox', { name: 'رمز عبور' }).fill('admin');
  await page.getByRole('button', { name: 'ورود' }).click();
  await expect(page).toHaveURL(/\/book/, { timeout: 15_000 });
}

async function scan(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).analyze();
  if (results.violations.length) {
    // Machine-readable diagnostics contain only a tag and computed contrast values,
    // never element text, attributes, HTML, credentials or test data.
    for (const violation of results.violations) {
      if (violation.id !== 'color-contrast') continue;
      for (const node of violation.nodes) {
        const tag = /^<([a-z][a-z0-9-]*)/i.exec(node.html)?.[1]?.toLowerCase() ?? 'unknown';
        for (const check of [...node.any, ...node.all, ...node.none]) {
          const data = check.data as { fgColor?: unknown; bgColor?: unknown; contrastRatio?: unknown } | null;
          const color = (value: unknown) => typeof value === 'string' && /^#[0-9a-f]{3,8}$/i.test(value) ? value : 'unknown';
          const ratio = typeof data?.contrastRatio === 'number' && Number.isFinite(data.contrastRatio) ? data.contrastRatio : 0;
          if (check.id === 'color-contrast') console.log(`AXE_CONTRAST:${tag},${color(data?.fgColor)},${color(data?.bgColor)},${ratio}`);
        }
      }
    }
    console.log(
      `==== axe violations on ${label} ====\n` +
        JSON.stringify(
          results.violations.map((v) => ({
            id: v.id,
            impact: v.impact,
            nodes: v.nodes.map((node) => ({ target: node.target, html: node.html })),
            help: v.help,
          })),
          null,
          2,
        ),
    );
  }
  return results.violations;
}

test.describe('Accessibility', () => {
  test('login page has no axe violations', async ({ page }) => {
    await page.goto('/login');
    const violations = await scan(page, 'login');
    expect(violations, `A11y violations:\n${JSON.stringify(violations, null, 2)}`).toHaveLength(0);
  });

  test('book page has no axe violations', async ({ page }) => {
    await login(page);
    await page.waitForLoadState('networkidle').catch(() => {});
    const violations = await scan(page, 'book');
    expect(violations, `A11y violations:\n${JSON.stringify(violations, null, 2)}`).toHaveLength(0);
  });

  test('people page has no axe violations', async ({ page }) => {
    await login(page);
    await page.goto('/person');
    await page.waitForLoadState('networkidle').catch(() => {});
    const violations = await scan(page, 'people');
    expect(violations, `A11y violations:\n${JSON.stringify(violations, null, 2)}`).toHaveLength(0);
  });

  test('reservations page has no axe violations', async ({ page }) => {
    await login(page);
    await page.goto('/reservation');
    await page.waitForLoadState('networkidle').catch(() => {});
    const violations = await scan(page, 'reservations');
    expect(violations, `A11y violations:\n${JSON.stringify(violations, null, 2)}`).toHaveLength(0);
  });

  test('dashboard page has no axe violations', async ({ page }) => {
    await login(page);
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle').catch(() => {});
    const violations = await scan(page, 'dashboard');
    expect(violations, `A11y violations:\n${JSON.stringify(violations, null, 2)}`).toHaveLength(0);
  });

  test('loan modal has no axe violations', async ({ page }) => {
    await login(page);
    await page.goto('/loan');
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.getByRole('button', { name: /ثبت امانت جدید/ }).click();
    await page.waitForTimeout(500);
    const violations = await scan(page, 'loan modal');
    expect(violations, `A11y violations:\n${JSON.stringify(violations, null, 2)}`).toHaveLength(0);
  });
});
