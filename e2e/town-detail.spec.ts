import { test, expect, Page } from '@playwright/test';
import { SURNAMES, SHOPS } from '../packages/shared/src/index';

const ready = async (page: Page) => { await page.goto('/'); await page.waitForFunction(() => !!(window as any).__vc); };

test('buildings have windows, doors and Indian-named shop signs', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await ready(page);
  const t = await page.evaluate(() => ({ windows: (window as any).__vc.town.windows, doors: (window as any).__vc.town.doors }));
  expect(t.doors).toBe(96);
  expect(t.windows).toBeGreaterThan(1500);
  await page.evaluate(() => { const v = (window as any).__vc; v.setYaw(Math.PI / 2); v.teleport(-33, -80); });
  await expect.poll(() => page.evaluate(() => (window as any).__vc.town.signs().length), { timeout: 10000 }).toBeGreaterThan(3);
  const names: string[] = await page.evaluate(() => (window as any).__vc.town.signs());
  for (const n of names) { expect(SURNAMES.some((s) => n.startsWith(s))).toBe(true); expect(SHOPS.some((s) => n.endsWith(s))).toBe(true); }
  expect(new Set(names).size).toBe(names.length);
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/signs.png' });
  // far away from every building near the border: signs are limited to the nearest few
  expect(names.length).toBeLessThanOrEqual(14);
  expect(errors).toEqual([]);
});

test('animals roam and make sounds you can hear when close', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await ready(page);
  await page.mouse.click(300, 300);                                   // a gesture lets the browser start audio
  const info = await page.evaluate(() => ({ count: (window as any).__vc.animals.count, kinds: (window as any).__vc.animals.kinds }));
  expect(info.count).toBe(16);
  expect([...info.kinds].sort()).toEqual(['cat', 'cow', 'dog', 'peacock']);
  const played0 = await page.evaluate(() => (window as any).__vc.animals.played);
  for (let i = 0; i < 4; i++) {                                       // animals 0..3 are a cow, dog, cat and peacock
    await page.evaluate((i) => { const v = (window as any).__vc, p = v.animals.pose(i); v.teleport(p.x, p.z); v.animals.call(i); }, i);
    await page.waitForTimeout(150);
  }
  expect(await page.evaluate(() => (window as any).__vc.animals.played)).toBe(played0 + 4);
  await page.screenshot({ path: 'test-results/animals.png' });
  expect(errors).toEqual([]);
});

test('animals move over time', async ({ page }) => {
  await ready(page);
  // animals pause now and then (grazing), so wait for the move instead of checking after a fixed time
  const a = await page.evaluate(() => (window as any).__vc.animals.pose(1));
  await expect.poll(async () => {
    const b = await page.evaluate(() => (window as any).__vc.animals.pose(1));
    return Math.hypot(a.x - b.x, a.z - b.z);
  }, { timeout: 20000 }).toBeGreaterThan(0.5);
});
