import { test, expect, devices, Page } from '@playwright/test';
import { fakeScreen, passGate } from './phone';

type Box = { name: string; x: number; y: number; width: number; height: number };

/** Every control a player needs on a phone, with its on-screen box. */
async function controls(page: Page): Promise<Box[]> {
  return page.evaluate(() => {
    const sel = ['#me', '#combatHud', '.tr button', '.bl button', '#minimap', '#joystick', '#btnFire', '#touchPad button'];
    const out: { name: string; x: number; y: number; width: number; height: number }[] = [];
    for (const s of sel) document.querySelectorAll(s).forEach((e, i) => {
      const r = (e as HTMLElement).getBoundingClientRect();
      if (r.width && r.height && getComputedStyle(e).display !== 'none') out.push({ name: `${s}#${i}`, x: r.x, y: r.y, width: r.width, height: r.height });
    });
    return out;
  });
}
const overlap = (a: Box, b: Box) => a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;

async function ready(page: Page) {
  await fakeScreen(page);
  await page.addInitScript(() => localStorage.setItem('vc.profile.v1', JSON.stringify({ avatar: { name: 'Phone Tester', age: 25, gender: 'female' }, vehicle: 'walk' })));
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__vc?.online && (window as any).__vc.id);
  await passGate(page);                                         // phones play full screen, sideways
}

// phones play in landscape only (portrait shows the rotate screen, see fullscreen.spec.ts)
for (const [label, device] of [['landscape', devices['Pixel 7 landscape']], ['small landscape', devices['iPhone SE landscape']]] as const) {
  test.describe(`phone ${label}`, () => {
    const { defaultBrowserType: _ignored, ...phone } = device;   // all tests run in Chromium; keep size, touch and mobile settings
    test.use(phone);

    test('touch layout: joystick, Fire and quick buttons, nothing overlaps or leaves the screen', async ({ page }) => {
      await ready(page);
      expect(await page.evaluate(() => document.body.classList.contains('touch'))).toBe(true);
      await expect(page.locator('#joystick')).toBeVisible();
      await expect(page.locator('#btnFire')).toBeVisible();
      await expect(page.locator('#touchPad button')).toHaveCount(3);
      await expect(page.locator('#vehicles')).toBeHidden();                 // replaced by the round vehicle button
      const fire = (await page.locator('#btnFire').boundingBox())!;
      expect(fire.width).toBeGreaterThanOrEqual(80);                          // a big thumb target
      const vw = page.viewportSize()!;
      const boxes = await controls(page);
      expect(boxes.length).toBeGreaterThan(12);
      for (const b of boxes) {
        expect(b.x, `${b.name} inside left`).toBeGreaterThanOrEqual(0);
        expect(b.y, `${b.name} inside top`).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width, `${b.name} inside right`).toBeLessThanOrEqual(vw.width + 0.5);
        expect(b.y + b.height, `${b.name} inside bottom`).toBeLessThanOrEqual(vw.height + 0.5);
      }
      const clashes: string[] = [];
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i], boxes[j])) clashes.push(`${boxes[i].name} x ${boxes[j].name}`);
      expect(clashes).toEqual([]);
      await page.screenshot({ path: `test-results/mobile-${label}.png` });
    });

    test('quick buttons change weapon and vehicle, honk, and holding Fire keeps an automatic weapon firing', async ({ page }) => {
      await ready(page);
      await page.evaluate(() => (window as any).__vc.teleport(-20, -60, 0));
      const w0 = await page.evaluate(() => (window as any).__vc.combat.me.w);
      await page.locator('#btnNextWeapon').tap();
      await expect.poll(() => page.evaluate(() => (window as any).__vc.combat.me.w)).not.toBe(w0);
      await page.locator('#btnVehicle').tap();
      await expect.poll(() => page.evaluate(() => (window as any).__vc.vehicle)).toBe('skates');
      await expect(page.locator('#btnVehicle')).toHaveText('Skates');
      await page.locator('#btnHornT').tap();
      await expect.poll(() => page.evaluate(() => (window as any).__vc.horn.played)).toBeGreaterThan(0);
      // hold Fire with the SMG
      await page.evaluate(() => (window as any).__vc.combat.weapon('smg'));
      const box = (await page.locator('#btnFire').boundingBox())!;
      const cdp = await page.context().newCDPSession(page);
      const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
      await page.waitForTimeout(900);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      const held = await page.evaluate(() => (window as any).__vc.combat.shots);
      expect(held).toBeGreaterThanOrEqual(3);
      await page.waitForTimeout(400);
      expect(await page.evaluate(() => (window as any).__vc.combat.shots)).toBe(held);   // stops when released
      // a tap with the pistol fires exactly once
      await page.evaluate(() => (window as any).__vc.combat.weapon('pistol'));
      await page.waitForTimeout(400);
      await page.locator('#btnFire').tap();
      await expect.poll(() => page.evaluate(() => (window as any).__vc.combat.shots)).toBe(held + 1);
    });

    test('panels open as a bottom sheet that fits the screen', async ({ page }) => {
      await ready(page);
      await page.locator('#btnScores').tap();
      const p = (await page.locator('#panel').boundingBox())!;
      const vw = page.viewportSize()!;
      expect(p.width).toBeGreaterThan(vw.width - 20);
      expect(p.y + p.height).toBeLessThanOrEqual(vw.height);
      await page.locator('#panelClose').tap();
      await expect(page.locator('#panel')).toBeHidden();
    });
  });
}


