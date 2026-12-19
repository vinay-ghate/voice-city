import { test, expect, devices } from '@playwright/test';
import { fakeScreen, passGate } from './phone';

// phones play sideways in full screen
const { defaultBrowserType: _x, ...phone } = devices['Pixel 7 landscape'];
test.use(phone);

test('android: drag rotates the camera, pinch zooms, joystick moves', async ({ page }) => {
  await fakeScreen(page);
  await page.goto('/'); await page.waitForFunction(() => !!(window as any).__vc);
  await passGate(page);
  await expect(page.locator('#joystick')).toBeVisible();
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, pts: { x: number; y: number; id?: number }[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: p.id ?? i })) });

  const yaw0 = await page.evaluate(() => (window as any).__vc.yaw);
  await touch('touchStart', [{ x: 250, y: 170 }]);
  for (let i = 1; i <= 8; i++) await touch('touchMove', [{ x: 250 - i * 20, y: 170 }]);
  await touch('touchEnd', []);
  const yaw1 = await page.evaluate(() => (window as any).__vc.yaw);
  expect(Math.abs(yaw1 - yaw0)).toBeGreaterThan(0.3);

  const z0 = await page.evaluate(() => (window as any).__vc.zoom);
  await touch('touchStart', [{ x: 180, y: 170, id: 0 }, { x: 240, y: 170, id: 1 }]);
  for (let i = 1; i <= 8; i++) await touch('touchMove', [{ x: 180 - i * 12, y: 170, id: 0 }, { x: 240 + i * 12, y: 170, id: 1 }]);
  await touch('touchEnd', []);
  const z1 = await page.evaluate(() => (window as any).__vc.zoom);
  expect(z1).toBeLessThan(z0);                                   // fingers apart = zoom in

  const box = (await page.locator('#joystick').boundingBox())!;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.evaluate(() => (window as any).__vc.teleport(-20, -90, 0));
  await touch('touchStart', [{ x: cx, y: cy }]);
  await touch('touchMove', [{ x: cx, y: cy - 40 }]);
  await page.waitForFunction(() => (window as any).__vc.me.speed > 1, null, { timeout: 15000 });
  await touch('touchEnd', []);
});


