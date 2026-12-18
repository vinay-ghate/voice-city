import { test, expect, Browser, Page } from '@playwright/test';

async function player(browser: Browser, name: string): Promise<Page> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript((n) => { if (!localStorage.getItem('vc.profile.v1')) localStorage.setItem('vc.profile.v1', JSON.stringify({ avatar: { name: n, age: 30, gender: 'male' }, vehicle: 'walk' })); }, name);
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__vc?.online && (window as any).__vc.id);
  await page.mouse.click(5, 300);                         // a gesture so the browser allows sounds
  return page;
}
const close = (...ps: Page[]) => Promise.all(ps.map((p) => p.context().close()));
const me = (p: Page) => p.evaluate(() => { const m = (window as any).__vc.me; return { x: m.x, z: m.z, ry: m.ry, speed: m.speed }; });
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

test('W moves where the character faces, not where the camera looks', async ({ browser }) => {
  const a = await player(browser, 'Asha');
  await a.evaluate(() => { const v = (window as any).__vc; v.teleport(-20, -70, 0); v.setYaw(Math.PI / 2); });      // facing +z, camera looking along +x
  const p0 = await me(a);
  await a.keyboard.down('w');
  await a.waitForFunction((z0) => (window as any).__vc.me.z > z0 + 2, p0.z, { timeout: 20000 });
  await a.keyboard.up('w');
  const p1 = await me(a);
  expect(p1.z - p0.z).toBeGreaterThan(2);
  expect(Math.abs(p1.x - p0.x)).toBeLessThan(0.8);
  await close(a);
});

test('A and D turn the character, S reverses, and the camera swings back behind', async ({ browser }) => {
  const a = await player(browser, 'Asha');
  await a.evaluate(() => (window as any).__vc.teleport(-20, -70, 0));
  await a.keyboard.down('a');
  await a.waitForFunction(() => (window as any).__vc.me.ry > 0.9, null, { timeout: 20000 });      // left = heading increases
  await a.keyboard.up('a');
  const turned = (await me(a)).ry;
  await a.keyboard.down('d');
  await a.waitForFunction((r) => (window as any).__vc.me.ry < r - 0.5, turned, { timeout: 20000 });  // right = heading decreases
  await a.keyboard.up('d');
  // walk forward along the new heading
  await a.evaluate(() => (window as any).__vc.teleport(-20, -70, 0.8));
  const p0 = await me(a);
  await a.keyboard.down('w');
  await a.waitForFunction(([x, z]) => Math.hypot((window as any).__vc.me.x - x, (window as any).__vc.me.z - z) > 2.5, [p0.x, p0.z], { timeout: 20000 });
  await a.keyboard.up('w');
  const p1 = await me(a);
  expect(Math.abs(wrap(Math.atan2(p1.x - p0.x, p1.z - p0.z) - 0.8))).toBeLessThan(0.25);          // moved along the heading
  // reverse goes backwards relative to the heading
  await a.evaluate(() => (window as any).__vc.teleport(-20, -70, 0));
  await a.keyboard.down('s');
  await a.waitForFunction(() => (window as any).__vc.me.z < -72, null, { timeout: 20000 });
  await a.keyboard.up('s');
  // look away by hand, then the view swings back behind the character
  await a.evaluate(() => (window as any).__vc.setYaw(2));
  await a.keyboard.down('w'); await a.waitForTimeout(300); await a.keyboard.up('w');
  await a.waitForFunction(() => { const v = (window as any).__vc; return Math.abs(Math.atan2(Math.sin(v.yaw - v.me.ry), Math.cos(v.yaw - v.me.ry))) < 0.3; }, null, { timeout: 30000 });
  await close(a);
});

test('the movement style can be switched to follow the camera, and is remembered', async ({ browser }) => {
  const a = await player(browser, 'Asha');
  await a.click('#btnHelp');
  await expect(a.locator('#panel')).toContainText('Movement style');
  await a.selectOption('#opt-controls', 'camera');
  await a.click('#panelClose');
  await a.evaluate(() => { const v = (window as any).__vc; v.teleport(-20, -70, 0); v.setYaw(Math.PI / 2); });       // camera looks along +x
  const p0 = await me(a);
  await a.keyboard.down('w');
  await a.waitForFunction((x0) => (window as any).__vc.me.x > x0 + 2, p0.x, { timeout: 20000 });                   // goes where the camera looks
  await a.keyboard.up('w');
  await a.reload(); await a.waitForFunction(() => !!(window as any).__vc);
  expect(await a.evaluate(() => (window as any).__vc.settings.controls)).toBe('camera');
  await close(a);
});

test('windows, door and roof disappear with the building when the camera is inside it', async ({ browser }) => {
  const a = await player(browser, 'Asha');
  const found = await a.evaluate(() => { const c = (window as any).__vc.colliders as any[]; const i = c.findIndex((b, k) => k < c.length - 1 && b.w >= 9.2 && b.h >= 12); return { i, b: c[i] }; });
  expect(found.i).toBeGreaterThanOrEqual(0);
  const b = found.b;
  await a.evaluate(([x, z]) => { const v = (window as any).__vc; v.teleport(x, z, -Math.PI / 2); }, [b.x - b.w / 2 - 1.3, b.z]);   // stand west of the wall, camera behind us: inside
  await expect.poll(() => a.evaluate(() => (window as any).__vc.town.inside), { timeout: 15000 }).toBe(found.i);
  expect(await a.evaluate(() => (window as any).__vc.town.hiddenWindows)).toBeGreaterThan(0);
  await a.screenshot({ path: 'test-results/inside.png' });
  await a.evaluate(() => (window as any).__vc.teleport(-20, -60, 0));                                                          // back on the road
  await expect.poll(() => a.evaluate(() => (window as any).__vc.town.inside), { timeout: 15000 }).toBe(-1);
  expect(await a.evaluate(() => (window as any).__vc.town.hiddenWindows)).toBe(0);
  await close(a);
});

test('horn: button and H key, other players hear it by distance, rate limited', async ({ browser }) => {
  const a = await player(browser, 'Asha'), b = await player(browser, 'Bharat'), c = await player(browser, 'Chitra');
  await a.evaluate(() => (window as any).__vc.teleport(-20, -20, 0)); await b.evaluate(() => (window as any).__vc.teleport(-10, -20, 0)); await c.evaluate(() => (window as any).__vc.teleport(80, 80, 0));
  await expect(a.locator('#btnHorn')).toContainText('Whistle');
  await a.keyboard.press('5'); await expect(a.locator('#btnHorn')).toContainText('Horn');
  await a.keyboard.press('3'); await expect(a.locator('#btnHorn')).toContainText('Bell');
  await a.keyboard.press('5');
  await expect.poll(() => a.evaluate(() => (window as any).__vc.players().length), { timeout: 10000 }).toBe(2);
  // wait until everyone sees everyone where they really are, and the sound system is running (slow machines lag a little)
  const seen = (p: Page, name: string) => p.evaluate((n) => { const q = (window as any).__vc.players().find((x: any) => x.name === n); return q ? Math.round(q.x) : null; }, name);
  await expect.poll(() => seen(b, 'Asha'), { timeout: 20000 }).toBe(-20);
  await expect.poll(() => seen(c, 'Asha'), { timeout: 20000 }).toBe(-20);
  await expect.poll(() => seen(a, 'Bharat'), { timeout: 20000 }).toBe(-10);
  for (const p of [a, b, c]) await expect.poll(() => p.evaluate(() => (window as any).__vc.audioState()), { timeout: 20000 }).toBe('running');
  const heard = (p: Page) => p.evaluate(() => ({ heard: (window as any).__vc.horn.heard, played: (window as any).__vc.horn.played }));
  await a.keyboard.press('h');
  await expect.poll(async () => (await heard(b)).heard, { timeout: 15000 }).toBeGreaterThanOrEqual(1);
  await expect.poll(async () => (await heard(c)).heard, { timeout: 15000 }).toBeGreaterThanOrEqual(1);
  expect((await heard(b)).played).toBe(1);              // Bharat is 10 units away: he hears it
  expect((await heard(c)).played).toBe(0);              // Chitra is far away: she gets the event but no sound
  expect((await heard(a)).played).toBe(1);              // and you hear your own horn at once
  await a.waitForTimeout(600);
  const base = (await heard(b)).heard;
  await a.click('#btnHorn');                                                                    // the on-screen button works
  await expect.poll(async () => (await heard(b)).heard, { timeout: 10000 }).toBe(base + 1);
  await a.waitForTimeout(600);
  await a.evaluate(() => { const h = (window as any).__vc.horn; h.press(); h.press(); h.press(); h.press(); });   // a burst: only the first goes out
  await a.waitForTimeout(1500);
  expect((await heard(b)).heard).toBe(base + 2);  await close(a, b, c);
});

test('help explains every button and a switch labels the buttons on screen', async ({ browser }) => {
  const a = await player(browser, 'Asha');
  await a.click('#btnHelp');
  const panel = a.locator('#panel');
  for (const t of ['Controls', 'What the buttons do', 'Chat', 'People', 'Mic', 'Games', 'Horn', 'Round map', 'Highlight and label every button']) await expect(panel).toContainText(t);
  expect(await a.evaluate(() => document.body.classList.contains('hints'))).toBe(false);
  await a.check('#opt-hints');
  expect(await a.evaluate(() => document.body.classList.contains('hints'))).toBe(true);
  const label = (id: string) => a.evaluate((id) => getComputedStyle(document.getElementById(id)!, '::after').content, id);
  expect(await label('btnChat')).toContain('Global chat');
  expect(await label('btnMic')).toContain('Talk');
  expect(await label('btnGames')).toContain('Play games');
  expect(await label('btnHorn')).toContain('Horn');
  await a.screenshot({ path: 'test-results/hints.png' });
  await a.reload(); await a.waitForFunction(() => !!(window as any).__vc);
  expect(await a.evaluate(() => document.body.classList.contains('hints'))).toBe(true);     // remembered
  await close(a);
});


