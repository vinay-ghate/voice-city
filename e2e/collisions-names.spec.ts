import { test, expect, Browser, Page } from '@playwright/test';

async function player(browser: Browser, name?: string): Promise<Page> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  if (name) await page.addInitScript((n) => { if (!localStorage.getItem('vc.profile.v1')) localStorage.setItem('vc.profile.v1', JSON.stringify({ avatar: { name: n, age: 30, gender: 'male' }, vehicle: 'walk' })); }, name);
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__vc?.online && (window as any).__vc.id);
  return page;
}
const close = (...ps: Page[]) => Promise.all(ps.map((p) => p.context().close()));

test('a car cannot drive through another player: vehicles bump and stay apart', async ({ browser }) => {
  const a = await player(browser, 'Driver'), b = await player(browser, 'Walker');
  await b.evaluate(() => (window as any).__vc.teleport(-20, -62));
  await a.evaluate(() => { const v = (window as any).__vc; v.setYaw(0); v.teleport(-20, -80); });
  await a.keyboard.press('5');
  await expect.poll(() => a.evaluate(() => (window as any).__vc.players().find((p: any) => p.name === 'Walker')?.z), { timeout: 10000 }).toBeCloseTo(-62, 0);
  await a.keyboard.down('w');
  await a.waitForFunction(() => (window as any).__vc.bumps > 0, null, { timeout: 40000 });      // the car reaches the walker and bumps
  const min = await a.evaluate(() => new Promise<number>((resolve) => {                         // keep pushing for a while: never overlap
    const v = (window as any).__vc; let m = Infinity; const t0 = performance.now();
    const iv = setInterval(() => {
      const w = v.players().find((p: any) => p.name === 'Walker');
      if (w) m = Math.min(m, Math.hypot(v.me.x - w.x, v.me.z - w.z));
      if (performance.now() - t0 > 3000) { clearInterval(iv); resolve(m); }
    }, 40);
  }));
  await a.keyboard.up('w');
  expect(min).toBeGreaterThan(1.5);                     // car radius 1.5 + walker 0.5 = 2, minus a little for network lag
  await a.screenshot({ path: 'test-results/collision.png' });
  await close(a, b);
});
test('two walkers cannot stand inside each other', async ({ browser }) => {
  const a = await player(browser, 'Asha'), b = await player(browser, 'Bharat');
  await a.evaluate(() => (window as any).__vc.teleport(-20, -40));
  await b.evaluate(() => (window as any).__vc.teleport(-20, -40));
  await expect.poll(async () => {
    const [pa, pb] = await Promise.all([a.evaluate(() => (window as any).__vc.me), b.evaluate(() => (window as any).__vc.me)]);
    return Math.hypot(pa.x - pb.x, pa.z - pb.z);
  }, { timeout: 10000 }).toBeGreaterThan(0.9);
  await close(a, b);
});

test('new users get different random two-word names, not a common one', async ({ browser }) => {
  const names: string[] = [];
  for (let i = 0; i < 6; i++) {                                // one page at a time: each fresh browser profile is a "first visit"
    const p = await player(browser);
    names.push(await p.evaluate(() => (window as any).__vc.avatar.name));
    await close(p);
  }
  for (const n of names) expect(n).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
  expect(new Set(names).size).toBeGreaterThanOrEqual(4);
});
test('if a name is already in use the newcomer gets a number and keeps it after reload', async ({ browser }) => {
  const first = await player(browser, 'Twin');
  const second = await player(browser, 'Twin');
  await expect.poll(() => second.evaluate(() => (window as any).__vc.avatar.name)).toBe('Twin 2');
  await expect(second.locator('#meName')).toHaveText('Twin 2');
  expect(await first.evaluate(() => (window as any).__vc.avatar.name)).toBe('Twin');
  expect(await second.evaluate(() => JSON.parse(localStorage.getItem('vc.profile.v1')!).avatar.name)).toBe('Twin 2');
  expect((await first.evaluate(() => (window as any).__vc.players().map((p: any) => p.name)))).toEqual(['Twin 2']);
  await close(first, second);
});

