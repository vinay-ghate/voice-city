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

  // look around with the right thumb (the lower left is the joystick area)
  const yaw0 = await page.evaluate(() => (window as any).__vc.yaw);
  await touch('touchStart', [{ x: 650, y: 170 }]);
  for (let i = 1; i <= 8; i++) await touch('touchMove', [{ x: 650 - i * 20, y: 170 }]);
  await touch('touchEnd', []);
  const yaw1 = await page.evaluate(() => (window as any).__vc.yaw);
  expect(Math.abs(yaw1 - yaw0)).toBeGreaterThan(0.3);

  const z0 = await page.evaluate(() => (window as any).__vc.zoom);
  await touch('touchStart', [{ x: 560, y: 150, id: 0 }, { x: 620, y: 150, id: 1 }]);
  for (let i = 1; i <= 8; i++) await touch('touchMove', [{ x: 560 - i * 10, y: 150, id: 0 }, { x: 620 + i * 10, y: 150, id: 1 }]);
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



test('floating joystick: the stick jumps under the left thumb anywhere in the lower left, is sensitive, and goes back when lifted', async ({ page }) => {
  await fakeScreen(page);
  await page.goto('/'); await page.waitForFunction(() => (window as any).__vc?.online && (window as any).__vc.id);
  await passGate(page);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, pts: { x: number; y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: i })) });
  const rest = (await page.locator('#joystick').boundingBox())!;
  const vw = page.viewportSize()!;
  // a point well away from where the stick rests: right of it and higher up
  const at = { x: Math.round(vw.width * 0.3), y: Math.round(vw.height * 0.55) };
  expect(Math.hypot(at.x - (rest.x + rest.width / 2), at.y - (rest.y + rest.height / 2))).toBeGreaterThan(80);
  await page.evaluate(() => (window as any).__vc.teleport(-20, -90, 0));
  await touch('touchStart', [at]);
  // the stick is now centred under the thumb
  await expect.poll(async () => { const b = (await page.locator('#joystick').boundingBox())!; return Math.round(Math.hypot(b.x + b.width / 2 - at.x, b.y + b.height / 2 - at.y)); }).toBeLessThan(3);
  await expect(page.locator('#joystick')).toHaveClass(/active/);
  expect(await page.evaluate(() => (window as any).__vc.joy)).toEqual({ x: 0, y: 0 });
  // 20 px up is already well over half speed (the old stick gave 0.3 here), 45 px is full speed
  await touch('touchMove', [{ x: at.x, y: at.y - 20 }]);
  await expect.poll(() => page.evaluate(() => -(window as any).__vc.joy.y)).toBeGreaterThan(0.45);
  await touch('touchMove', [{ x: at.x, y: at.y - 45 }]);
  await expect.poll(() => page.evaluate(() => (window as any).__vc.joy.y)).toBe(-1);
  await page.waitForFunction(() => (window as any).__vc.me.speed > 3, null, { timeout: 15000 });
  await touch('touchEnd', []);
  // lifting the thumb stops and the stick returns to its resting place
  await expect.poll(() => page.evaluate(() => (window as any).__vc.joy)).toEqual({ x: 0, y: 0 });
  await expect.poll(async () => { const b = (await page.locator('#joystick').boundingBox())!; return Math.round(Math.abs(b.x - rest.x) + Math.abs(b.y - rest.y)); }).toBeLessThan(2);
  // the buttons above the zone still work
  await page.locator('#btnScores').tap();
  await expect(page.locator('#panel')).toBeVisible();
});
