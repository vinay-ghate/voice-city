import { test, expect } from '@playwright/test';

test('town renders with HUD and a random avatar', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('#meName')).not.toBeEmpty();
  await expect(page.locator('#vehicles button[data-vehicle]')).toHaveCount(5);
  await expect(page.locator('#btnHorn')).toBeVisible();
  await page.waitForFunction(() => !!(window as any).__vc);
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/town.png' });
  expect(errors).toEqual([]);
});

