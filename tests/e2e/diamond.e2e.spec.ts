import { test, expect } from '@playwright/test';

const VIEWPORTS = [
  { name: 'desktop-1920', width: 1920, height: 1080 },
  { name: 'laptop-1366', width: 1366, height: 768 },
  { name: 'tablet-landscape', width: 1024, height: 768 },
  { name: 'tablet-portrait', width: 768, height: 1024 },
  { name: 'mobile-390', width: 390, height: 844 },
];

test.describe('Operation Diamond — Public & Auth UI Verification', () => {
  test('Login page renders cleanly with zero hardcoded passwords and zero 404 /api/db errors', async ({ page }) => {
    const consoleErrors: string[] = [];
    const failedApiDb: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('response', (res) => {
      if (res.url().includes('/api/db')) failedApiDb.push(res.url());
    });

    await page.goto('/login', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Camila Rodrigues' })).toBeVisible();

    // Ensure no hardcoded credentials are pre-filled
    const emailInput = page.locator('input[type="email"]');
    const passInput = page.locator('input[type="password"]');
    await expect(emailInput).toHaveValue('');
    await expect(passInput).toHaveValue('');

    expect(failedApiDb).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  for (const vp of VIEWPORTS) {
    test(`Responsive layout check (${vp.name}: ${vp.width}x${vp.height}) has zero horizontal overflow`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/login', { waitUntil: 'networkidle' });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      expect(overflow).toBe(false);
    });
  }
});
