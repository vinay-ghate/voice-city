import { test, expect, Page } from '@playwright/test';

// playwright.config.ts sets VC_PRACTICE_KILLS_PER_LEVEL=1, so every knock-out is a new level here (10 for real).
const vc = (p: Page, fn: string) => p.evaluate(fn);
const bots = (p: Page) => p.evaluate(() => (window as any).__vc.players().filter((x: any) => x.bot));
const people = (p: Page) => p.evaluate(() => (window as any).__vc.players().filter((x: any) => !x.bot));

async function ready(page: Page, name: string) {
  await page.addInitScript((n) => localStorage.setItem('vc.profile.v1', JSON.stringify({ avatar: { name: n, age: 28, gender: 'male' }, vehicle: 'walk' })), name);
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__vc?.online && (window as any).__vc.id);
}

test('practice: bots spawn, hunt and hurt you, can be knocked out, get harder with your knock-outs, and stay out of the public city', async ({ page, browser }) => {
  test.slow();
  const t = Math.random().toString(36).slice(2, 7);
  await ready(page, `Learner ${t}`);
  // someone else in the public city, to check that bots never show up there
  const other = await (await browser.newContext()).newPage();
  await ready(other, `Watcher ${t}`);

  await page.locator('#btnRoom').click();
  await page.locator('#room-practice').click();
  await expect.poll(() => vc(page, '__vc.room.current.kind')).toBe('practice');
  await expect(page.locator('#btnRoom')).toHaveText('Practice L1');
  await expect(page.locator('#practice-level')).toHaveText('1 of 10');
  await expect.poll(async () => (await bots(page)).length).toBe(2);
  expect(await people(page)).toEqual([]);                             // just you
  for (const b of await bots(page)) expect(b.name).toMatch(/^Bot /);
  expect(new URL(page.url()).searchParams.get('room')).toBeNull();

  // the people panel marks them as bots, with no mute button
  await page.locator('#btnPeople').click();
  await expect(page.locator('#panelBody .item').first()).toContainText('practice bot');
  await expect(page.locator('#panelBody [data-mute]')).toHaveCount(0);

  // bots roam the city; walk up to one (about 9 m away, in the open) and it notices you and fights
  await expect.poll(async () => {
    await page.evaluate(() => {
      const v = (window as any).__vc;
      if (!v.combat.me.alive) return;
      const b = v.players().find((x: any) => x.bot && x.alive);
      if (!b) return;
      const free = (x: number, z: number) => Math.abs(x) < 95 && Math.abs(z) < 95 && Math.hypot(x, z) > 15 &&
        !v.colliders.some((c: any) => Math.abs(x - c.x) < c.w / 2 + 1 && Math.abs(z - c.z) < c.d / 2 + 1);
      const spot = [[9, 0], [-9, 0], [0, 9], [0, -9]].map(([dx, dz]) => [b.x + dx, b.z + dz]).find(([x, z]) => free(x, z));
      if (spot) v.teleport(spot[0], spot[1]);
    });
    return vc(page, '__vc.combat.me.hp < 100 || __vc.combat.me.deaths > 0');
  }, { timeout: 60000, intervals: [3000] }).toBe(true);
  await page.screenshot({ path: 'test-results/practice.png' });

  // time alone does not make it harder
  expect(await vc(page, '__vc.practice().level')).toBe(1);

  // knock bots out: stand next to one, face it, and fire the shotgun
  await page.evaluate(() => (window as any).__vc.combat.weapon('shotgun'));
  await expect.poll(async () => {
    await page.evaluate(() => {
      const v = (window as any).__vc;
      if (!v.combat.me.alive) return;
      const b = v.players().filter((x: any) => x.bot && x.alive).sort((a: any, c: any) => Math.hypot(a.x - v.me.x, a.z - v.me.z) - Math.hypot(c.x - v.me.x, c.z - v.me.z))[0];
      if (!b) return;
      v.teleport(b.x - 1.5, b.z, Math.PI / 2);            // stand 1.5 units west of the bot, facing east (+x)
    });
    // two frames: the new position goes to the server before the shot (same socket, in order)
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.evaluate(() => (window as any).__vc.combat.fire());
    return page.evaluate(() => (window as any).__vc.combat.me.kills);
  }, { timeout: 90000, intervals: [250] }).toBeGreaterThanOrEqual(2);

  // two knock-outs = level 3 here: three bots, and the button and the panel show it
  await expect.poll(() => vc(page, '__vc.practice()?.level ?? 0'), { timeout: 10000 }).toBe(3);
  expect(await vc(page, '__vc.practice().kills')).toBe(2);
  await expect.poll(async () => (await bots(page)).length, { timeout: 10000 }).toBe(3);
  await expect(page.locator('#btnRoom')).toHaveText('Practice L3');
  await page.locator('#btnRoom').click();
  await expect(page.locator('#practice-level')).toHaveText('3 of 10');
  await expect(page.locator('#practice-box')).toContainText('1 more knock-out to level 4');

  // the public city never saw a bot
  expect((await other.evaluate(() => (window as any).__vc.players())).filter((x: any) => x.bot || /^Bot /.test(x.name))).toEqual([]);

  // back to the public city: bots are gone
  await page.locator('#room-public').click();
  await expect.poll(() => vc(page, '__vc.room.current.kind')).toBe('public');
  await expect.poll(async () => (await bots(page)).length).toBe(0);
  await expect(page.locator('#btnRoom')).toHaveText('Public');
  await other.context().close();
});
