import { test, expect } from '@playwright/test';

// Optional smoke test against a deployed server: LIVE_URL=https://example.org/voice-city/ npx playwright test e2e/live.spec.ts
const url = process.env.LIVE_URL;
test.skip(!url, 'set LIVE_URL to run');

test('deployed site loads, connects and shows the town', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const failed: string[] = [];
  page.on('response', (r) => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`); });
  await page.goto(url!);
  await page.waitForFunction(() => (window as any).__vc?.online && (window as any).__vc.id, null, { timeout: 30000 });
  await expect(page.locator('#meName')).not.toBeEmpty();
  await expect(page.locator('#vehicles button[data-vehicle]')).toHaveCount(5);
  expect(await page.evaluate(() => (window as any).__vc.town.doors)).toBe(96);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/live.png' });
  expect(errors).toEqual([]);
  expect(failed).toEqual([]);
});
