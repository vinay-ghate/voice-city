import { test, expect, devices } from '@playwright/test';
import { fakeScreen, passGate } from './phone';

const strip = (d: (typeof devices)[string]) => { const { defaultBrowserType: _x, ...rest } = d; return rest; };
const ready = (page: import('@playwright/test').Page) => page.waitForFunction(() => !!(window as any).__vc);

test('desktop: no full-screen or rotate screen', async ({ page }) => {
  await page.goto('/'); await ready(page);
  expect(await page.evaluate(() => (window as any).__vc.gate)).toBe('none');
  await expect(page.locator('#gate')).toBeHidden();
});

test('the app manifest asks for full screen in landscape and is served with the right type', async ({ request }) => {
  const r = await request.get('/manifest.webmanifest');
  expect(r.status()).toBe(200);
  expect(r.headers()['content-type']).toContain('application/manifest+json');
  expect(await r.json()).toMatchObject({ display: 'fullscreen', orientation: 'landscape', start_url: './' });
  expect((await request.get('/icon.svg')).status()).toBe(200);
});

test.describe('phone held sideways', () => {
  test.use(strip(devices['Pixel 7 landscape']));
  test('asks for a tap, then goes full screen and locks landscape; leaving full screen asks again', async ({ page }) => {
    await fakeScreen(page);
    await page.goto('/'); await ready(page);
    expect(await page.evaluate(() => (window as any).__vc.gate)).toBe('tap');
    await expect(page.locator('#gateTap')).toBeVisible();
    await expect(page.locator('#gateTap')).toContainText('full screen');
    await page.screenshot({ path: 'test-results/gate-tap.png' });
    // the gate covers the game: the Fire button cannot be tapped through it
    const fireCovered = await page.evaluate(() => { const r = document.getElementById('btnFire')!.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('#gate') !== null; });
    expect(fireCovered).toBe(true);
    await passGate(page);
    expect(await page.evaluate(() => (window as any).__fsCalls)).toBe(1);
    expect(await page.evaluate(() => (window as any).__locks)).toEqual(['landscape']);
    await expect(page.locator('#gate')).toBeHidden();
    await expect(page.locator('#btnFire')).toBeVisible();
    await page.evaluate(() => document.exitFullscreen());                 // the player swipes out of full screen
    await expect.poll(() => page.evaluate(() => (window as any).__vc.gate)).toBe('tap');
    await passGate(page);
    expect(await page.evaluate(() => (window as any).__fsCalls)).toBe(2);
  });
});

test.describe('phone held upright', () => {
  test.use(strip(devices['Pixel 7']));
  test('after the tap it still asks to turn the phone sideways while upright', async ({ page }) => {
    await fakeScreen(page);
    await page.goto('/'); await ready(page);
    await page.locator('#gateButton').tap();
    await expect.poll(() => page.evaluate(() => (window as any).__vc.gate)).toBe('rotate');
    expect(await page.evaluate(() => (window as any).__locks)).toEqual(['landscape']);
    await expect(page.locator('#gateRotate')).toBeVisible();
    await expect(page.locator('#gateRotate')).toContainText('Turn your phone sideways');
    await expect(page.locator('#gateIosTip')).toBeHidden();
    await page.screenshot({ path: 'test-results/gate-rotate.png' });
    // turning the phone (the screen becomes wide) lets you play
    await page.setViewportSize({ width: 915, height: 412 });
    await expect.poll(() => page.evaluate(() => (window as any).__vc.gate)).toBe('none');
    await expect(page.locator('#gate')).toBeHidden();
  });
});

test.describe('iPhone (no full screen for web pages)', () => {
  test.use(strip(devices['iPhone 13']));
  test('upright shows the rotate screen with the Add to Home Screen tip; sideways plays', async ({ page }) => {
    await fakeScreen(page, { noFullscreen: true });
    await page.goto('/'); await ready(page);
    expect(await page.evaluate(() => (window as any).__vc.gate)).toBe('rotate');
    await expect(page.locator('#gateIosTip')).toBeVisible();
    await page.setViewportSize({ width: 844, height: 390 });
    await expect.poll(() => page.evaluate(() => (window as any).__vc.gate)).toBe('none');
  });
});
