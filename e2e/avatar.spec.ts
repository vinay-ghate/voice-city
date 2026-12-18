import { test, expect, Page } from '@playwright/test';

const vc = (page: Page) => page.evaluate(() => ({ x: (window as any).__vc.me.x, z: (window as any).__vc.me.z }));
const ready = async (page: Page) => { await page.goto('/'); await page.waitForFunction(() => !!(window as any).__vc); };

test('first visit gets a random avatar with age and gender, saved in the browser', async ({ page }) => {
  await ready(page);
  const a1 = await page.evaluate(() => (window as any).__vc.avatar);
  expect(a1.age).toBeGreaterThan(0);
  expect(['female', 'male', 'nonbinary']).toContain(a1.gender);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('vc.profile.v1')!));
  expect(stored.avatar.name).toBe(a1.name);
  await page.reload(); await page.waitForFunction(() => !!(window as any).__vc);
  expect((await page.evaluate(() => (window as any).__vc.avatar)).name).toBe(a1.name);
});

test('edit name, age, gender and clothes; changes persist after reload', async ({ page }) => {
  await ready(page);
  await page.click('#me');
  await page.fill('#ed-name', 'Maple Tester');
  await page.fill('#ed-age', '12');
  await page.selectOption('#ed-gender', 'female');
  await page.selectOption('#ed-topStyle', 'hoodie');
  await page.selectOption('#ed-bottomStyle', 'skirt');
  await page.selectOption('#ed-hairStyle', 'bun');
  await expect(page.locator('#meName')).toHaveText('Maple Tester');
  await expect(page.locator('#meMeta')).toHaveText('12 \u00b7 female');
  await page.screenshot({ path: 'test-results/editor.png' });
  await page.reload(); await page.waitForFunction(() => !!(window as any).__vc);
  const a = await page.evaluate(() => (window as any).__vc.avatar);
  expect(a).toMatchObject({ name: 'Maple Tester', age: 12, gender: 'female', topStyle: 'hoodie', bottomStyle: 'skirt', hairStyle: 'bun' });
});

test('vehicles reach their own top speed and the choice is remembered', async ({ page }) => {
  await ready(page);
  const top = { walk: 5, cycle: 9, car: 22 } as const;
  const keys = { walk: '1', cycle: '3', car: '5' } as const;
  const reached: Record<string, number> = {};
  for (const kind of ['walk', 'cycle', 'car'] as const) {
    await page.evaluate(() => { const v = (window as any).__vc; v.teleport(-20, -95, 0); });
    await page.keyboard.press(keys[kind]);
    await page.keyboard.down('w');
    await page.waitForFunction((m) => (window as any).__vc.me.speed >= m * 0.9, top[kind], { timeout: 20000 });
    reached[kind] = await page.evaluate(() => (window as any).__vc.me.speed);
    await page.keyboard.up('w');
    expect(reached[kind]).toBeLessThanOrEqual(top[kind] + 0.01);
  }
  expect(reached.cycle).toBeGreaterThan(reached.walk);
  expect(reached.car).toBeGreaterThan(reached.cycle);
  await page.screenshot({ path: 'test-results/car.png' });
  await page.reload(); await page.waitForFunction(() => !!(window as any).__vc);
  expect(await page.evaluate(() => (window as any).__vc.vehicle)).toBe('car');
  await expect(page.locator('#vehicles button[data-vehicle=car]')).toHaveAttribute('aria-pressed', 'true');
});
test('walking into a building is blocked', async ({ page }) => {
  await ready(page);
  const b = await page.evaluate(() => (window as any).__vc.colliders[0]);
  await page.evaluate((b) => { const v = (window as any).__vc; v.teleport(b.x, b.z - b.d / 2 - 4, 0); }, b);
  await page.keyboard.press('1');
  const wall = b.z - b.d / 2;
  await page.keyboard.down('w');
  await page.waitForFunction((w) => (window as any).__vc.me.z > w - 0.8, wall, { timeout: 30000 });   // reached the wall (slow machines take longer)
  await page.waitForTimeout(1500);                                                                    // keep pushing against it
  await page.keyboard.up('w');
  const p = await vc(page);
  expect(p.z).toBeLessThan(wall);                // did not go through
  expect(p.z).toBeGreaterThan(wall - 1.5);       // and stopped right at it
});





