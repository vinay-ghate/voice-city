import { test, expect, Browser, Page } from '@playwright/test';
import { CITY, RESPAWN_MS, damageAt } from '../packages/shared/src/index';

async function player(browser: Browser, name: string): Promise<Page> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript((n) => {
    if (!localStorage.getItem('vc.profile.v1')) localStorage.setItem('vc.profile.v1', JSON.stringify({ avatar: { name: n, age: 30, gender: 'female' }, vehicle: 'walk' }));
  }, name);
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__vc?.online && (window as any).__vc.id);
  await page.keyboard.press('Shift');          // a key press lets the browser start audio (a click on the scene would fire)
  return page;
}
const close = (...ps: Page[]) => Promise.all(ps.map((p) => p.context().close()));
const vc = <T>(p: Page, fn: (v: any) => T) => p.evaluate(`(${fn.toString()})(window.__vc)`) as Promise<T>;
const mine = (p: Page) => vc(p, (v) => v.combat.me) as Promise<{ hp: number; kills: number; deaths: number; alive: boolean; w: string }>;
const seen = (p: Page, name: string) => p.evaluate((n) => (window as any).__vc.players().find((x: any) => x.name === n), name);

/** A stands at (-20,-60) facing +z, B stands 10 units ahead; both wait until each sees the other there and spawn protection is over. */
async function duel(browser: Browser, weapon = 'sniper') {
  const a = await player(browser, 'Asha'), b = await player(browser, 'Bharat');
  await a.evaluate(() => (window as any).__vc.teleport(-20, -60, 0));
  await b.evaluate(() => (window as any).__vc.teleport(-20, -50, Math.PI));
  await expect.poll(async () => Math.round((await seen(a, 'Bharat'))?.z ?? 0), { timeout: 20000 }).toBe(-50);
  await expect.poll(async () => Math.round((await seen(b, 'Asha'))?.z ?? 0), { timeout: 20000 }).toBe(-60);
  await a.evaluate((w) => (window as any).__vc.combat.weapon(w), weapon);
  await expect.poll(async () => (await seen(b, 'Asha'))?.held, { timeout: 15000 }).toBe(weapon);
  await a.waitForTimeout(2800);                                   // spawn protection
  return { a, b };
}
const shoot = async (p: Page) => {
  await p.evaluate(() => (window as any).__vc.setYaw(0));
  await expect.poll(() => vc(p, (v) => v.combat.fire()), { timeout: 5000 }).toBe(true);
};

test('the weapon list: six weapons, equip one, G cycles, the choice shows in the hand and is remembered', async ({ browser }) => {
  const a = await player(browser, 'Asha'), b = await player(browser, 'Bharat');
  await a.click('#btnWeapon');
  await expect(a.locator('#panel .weapon-row')).toHaveCount(6);
  for (const t of ['Fists', 'Pistol', 'SMG', 'Shotgun', 'Sniper', 'Water blaster', 'hold to fire', 'damage']) await expect(a.locator('#panel')).toContainText(t);
  await a.click('[data-weapon="shotgun"]');
  await expect(a.locator('#btnWeapon')).toContainText('Shotgun');
  await expect(a.locator('[data-weapon="shotgun"]')).toHaveText('Equipped');
  expect(await vc(a, (v) => v.combat.held)).toBe('shotgun');
  await expect.poll(async () => (await seen(b, 'Asha'))?.held, { timeout: 15000 }).toBe('shotgun');   // others see it in your hand
  await a.click('#panelClose');
  await a.keyboard.press('g');
  await expect(a.locator('#btnWeapon')).toContainText('Sniper');
  await a.screenshot({ path: 'test-results/weapons.png' });
  await a.reload(); await a.waitForFunction(() => (window as any).__vc?.online);
  await expect(a.locator('#btnWeapon')).toContainText('Sniper');
  await expect.poll(async () => (await seen(b, 'Asha'))?.held, { timeout: 15000 }).toBe('sniper');
  await close(a, b);
});

test('shots hit, damage depends on the weapon, and the F key fires', async ({ browser }) => {
  const { a, b } = await duel(browser, 'pistol');
  await a.evaluate(() => (window as any).__vc.setYaw(0));
  await a.keyboard.press('f');
  const pistol = damageAt('pistol', 10);
  await expect.poll(async () => (await mine(b)).hp, { timeout: 15000 }).toBe(100 - pistol);
  await expect(b.locator('#hpText')).toHaveText(String(100 - pistol));
  await expect.poll(() => vc(a, (v) => v.combat.hits), { timeout: 10000 }).toBe(1);
  await expect.poll(async () => (await seen(a, 'Bharat'))?.hp, { timeout: 10000 }).toBe(100 - pistol);   // the health bar over Bharat
  expect(await vc(a, (v) => v.combat.tracers)).toBeGreaterThanOrEqual(0);
  await a.evaluate(() => (window as any).__vc.combat.weapon('shotgun'));
  await expect.poll(async () => (await seen(b, 'Asha'))?.held, { timeout: 15000 }).toBe('shotgun');
  await shoot(a);
  await expect.poll(async () => (await mine(b)).hp, { timeout: 15000 }).toBe(100 - pistol - damageAt('shotgun', 10));
  expect(damageAt('shotgun', 10)).not.toBe(pistol);
  await a.screenshot({ path: 'test-results/shooting.png' });
  await close(a, b);
});

test('knock-out, respawn at a random point, and kill counts that survive dying', async ({ browser }) => {
  const { a, b } = await duel(browser, 'sniper');
  await shoot(a); await a.waitForTimeout(1700); await shoot(a);          // 75 + 75
  await expect.poll(async () => (await mine(b)).alive, { timeout: 15000 }).toBe(false);
  // knocked out (the respawn comes 3 s later, so check this first): cannot move or shoot
  const before = await vc(b, (v) => ({ x: v.me.x, z: v.me.z }));
  await b.keyboard.down('w'); await b.waitForTimeout(600); await b.keyboard.up('w');
  const still = await vc(b, (v) => ({ x: v.me.x, z: v.me.z, alive: v.combat.me.alive }));
  if (!still.alive) expect({ x: still.x, z: still.z }).toEqual(before);
  expect(await vc(b, (v) => v.combat.me.alive || !v.combat.fire())).toBe(true);
  await b.screenshot({ path: 'test-results/knockout.png' });
  expect(await vc(b, (v) => v.combat.me.deaths)).toBe(1);
  await expect(a.locator('#kd')).toContainText('1 kills');
  await expect(a.locator('#killfeed')).toContainText('You \u2192 Bharat');
  await expect(b.locator('#killfeed')).toContainText('Asha \u2192 You');
  // respawn somewhere else with full health; the death is kept
  await expect.poll(async () => (await mine(b)).alive, { timeout: RESPAWN_MS + 15000 }).toBe(true);
  await expect(b.locator('#koOverlay')).toBeHidden();
  expect(await mine(b)).toMatchObject({ hp: 100, deaths: 1 });
  const after = await vc(b, (v) => ({ x: v.me.x, z: v.me.z }));
  expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeGreaterThan(1);
  // Bharat takes revenge: Asha's kill stays even though she is knocked out
  await b.evaluate(() => (window as any).__vc.teleport(-20, -50, Math.PI));
  await expect.poll(async () => Math.round((await seen(a, 'Bharat'))?.z ?? 0), { timeout: 20000 }).toBe(-50);
  await b.evaluate(() => (window as any).__vc.combat.weapon('sniper'));
  await b.waitForTimeout(2800);
  await b.evaluate(() => (window as any).__vc.setYaw(Math.PI));
  await expect.poll(() => vc(b, (v) => v.combat.fire()), { timeout: 5000 }).toBe(true);
  await b.waitForTimeout(1700);
  await b.evaluate(() => (window as any).__vc.setYaw(Math.PI));
  await expect.poll(() => vc(b, (v) => v.combat.fire()), { timeout: 5000 }).toBe(true);
  await expect.poll(async () => (await mine(a)).alive, { timeout: 15000 }).toBe(false);
  expect(await mine(a)).toMatchObject({ kills: 1, deaths: 1 });
  expect(await mine(b)).toMatchObject({ kills: 1, deaths: 1 });
  // the scoreboard shows both
  await a.keyboard.press('Tab');
  await expect(a.locator('#scoreboard .score-row')).toHaveCount(2);
  await expect(a.locator('#scoreboard')).toContainText('Bharat');
  // closing the page resets the count
  await a.reload(); await a.waitForFunction(() => (window as any).__vc?.online);
  expect(await mine(a)).toMatchObject({ kills: 0, deaths: 0 });
  await close(a, b);
});

test('health slowly comes back when you are not hit for a while', async ({ browser }) => {
  const { a, b } = await duel(browser, 'pistol');
  await shoot(a);
  const hurt = 100 - damageAt('pistol', 10);
  await expect.poll(async () => (await mine(b)).hp, { timeout: 15000 }).toBe(hurt);
  await b.waitForTimeout(3000);
  expect((await mine(b)).hp).toBe(hurt);                           // not yet
  await expect.poll(async () => (await mine(b)).hp, { timeout: 20000 }).toBeGreaterThan(hurt);
  await expect.poll(async () => (await mine(b)).hp, { timeout: 30000 }).toBe(100);
  await close(a, b);
});

test('no fighting in the safe zone around the fountain', async ({ browser }) => {
  const a = await player(browser, 'Asha');
  await a.evaluate(() => (window as any).__vc.teleport(0, -6, 0));
  await expect(a.locator('#safeBadge')).toBeVisible();
  await a.evaluate(() => (window as any).__vc.combat.weapon('pistol'));
  expect(await vc(a, (v) => v.combat.fire())).toBe(false);
  await expect(a.locator('#toast')).toContainText('safe zone');
  expect(await vc(a, (v) => v.combat.shots)).toBe(0);
  await a.evaluate(() => (window as any).__vc.teleport(-20, -60, 0));
  await expect(a.locator('#safeBadge')).toBeHidden();
  await close(a);
});

test('a fence marks the edge of the city and you cannot pass it', async ({ browser }) => {
  const a = await player(browser, 'Asha');
  await a.evaluate((z) => (window as any).__vc.teleport(-20, z, 0), CITY.half - 8);
  await a.keyboard.down('w'); await a.waitForTimeout(2500); await a.keyboard.up('w');
  expect(await vc(a, (v) => v.me.z)).toBeLessThan(CITY.half);
  await a.evaluate(() => (window as any).__vc.setYaw(0));
  await a.waitForTimeout(800);
  await a.screenshot({ path: 'test-results/fence.png' });
  await close(a);
});




test('the knock-out screen names who did it and the player lies down', async ({ browser }) => {
  const { a, b } = await duel(browser, 'sniper');
  await shoot(a); await a.waitForTimeout(1700); await shoot(a);
  await expect(b.locator('#koOverlay')).toBeVisible({ timeout: 15000 });
  await expect(b.locator('#koText')).toContainText('by Asha with a Sniper');
  expect(await vc(b, (v) => v.combat.down)).toBe(true);
  await expect.poll(async () => (await seen(a, 'Bharat'))?.down, { timeout: 2500 }).toBe(true);
  await close(a, b);
});


test('a quick tap on the scene fires, a camera drag does not', async ({ browser }) => {
  const a = await player(browser, 'Asha');
  await a.evaluate(() => (window as any).__vc.teleport(-20, -60, 0));
  await a.evaluate(() => (window as any).__vc.combat.weapon('pistol'));
  const box = (await a.locator('#scene').boundingBox())!;
  const x = box.x + box.width * 0.4, y = box.y + box.height * 0.5;
  await a.mouse.move(x, y); await a.mouse.down(); await a.mouse.move(x + 80, y, { steps: 6 }); await a.mouse.up();   // drag
  expect(await vc(a, (v) => v.combat.shots)).toBe(0);
  await a.mouse.click(x, y);                                                                                     // tap
  await expect.poll(() => vc(a, (v) => v.combat.shots), { timeout: 5000 }).toBe(1);
  await close(a);
});

test('weapon keys 6 to 0 and minus pick each weapon directly', async ({ browser }) => {
  const a = await player(browser, 'Asha');
  const expectWeapon = async (key: string, w: string, label: string) => {
    await a.keyboard.press(key);
    await expect.poll(() => vc(a, (v) => v.combat.me.w)).toBe(w);
    await expect(a.locator('#btnWeapon')).toContainText(label);
  };
  await expectWeapon('7', 'pistol', 'Pistol'); await expectWeapon('8', 'smg', 'SMG'); await expectWeapon('9', 'shotgun', 'Shotgun');
  await expectWeapon('0', 'sniper', 'Sniper'); await expectWeapon('-', 'water', 'Water blaster'); await expectWeapon('6', 'fists', 'Fists');
  await a.keyboard.press('5');                                                  // 1 to 5 still choose vehicles
  await expect.poll(() => vc(a, (v) => v.vehicle)).toBe('car');
  expect(await vc(a, (v) => v.combat.me.w)).toBe('fists');
  await a.click('#btnWeapon');
  await expect(a.locator('.weapon-row kbd')).toHaveText(['6', '7', '8', '9', '0', '-']);
  await close(a);
});

test('shooting shows bullets that fly forward and disappear; there is no aim line', async ({ browser }) => {
  const a = await player(browser, 'Asha');
  await a.evaluate(() => { const v = (window as any).__vc; v.teleport(-20, -90, 0); v.setYaw(0); v.combat.weapon('sniper'); });
  await a.waitForTimeout(300);
  await a.evaluate(() => (window as any).__vc.combat.weapon('water'));           // slow drops are easy to see in flight
  await a.evaluate(() => (window as any).__vc.setYaw(0));
  // fire, then record the bullet on every frame until it lands (robust on slow machines)
  const track: number[] = await a.evaluate(() => new Promise<number[]>((resolve) => {
    const v = (window as any).__vc; v.combat.fire();
    const zs: number[] = [v.combat.fx.positions()[0]?.z]; const t0 = performance.now();
    const step = () => {
      const p = v.combat.fx.positions();
      if (!p.length || performance.now() - t0 > 4000) { resolve(zs); return; }
      zs.push(p[0].z); requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }));
  expect(track.length).toBeGreaterThanOrEqual(2);                                 // it was in the air for more than one frame
  for (let i = 1; i < track.length; i++) expect(track[i]).toBeGreaterThanOrEqual(track[i - 1]);
  expect(track.at(-1)!).toBeGreaterThan(track[0]);                                // and flew forward
  await a.screenshot({ path: 'test-results/bullets.png' });
  await expect.poll(() => vc(a, (v) => v.combat.fx.activeBullets), { timeout: 5000 }).toBe(0);
  // the shotgun throws a spray
  await a.evaluate(() => (window as any).__vc.combat.weapon('shotgun'));
  await a.waitForTimeout(950);
  expect(await a.evaluate(() => { const v = (window as any).__vc; v.combat.fire(); return v.combat.fx.activeBullets; })).toBe(5);
  // no long line drawn on the ground in front of the player any more
  const lines = await a.evaluate(() => (window as any).__vc.groundLines());
  expect(lines).toBe(0);
  await close(a);
});

test('aim dot: shows with a gun, locks onto a player in the line of fire, hides with fists and in the safe zone', async ({ browser }) => {
  const { a, b } = await duel(browser, 'pistol');
  const bId = await b.evaluate(() => (window as any).__vc.id);
  await a.evaluate(() => (window as any).__vc.setYaw(0));
  await expect.poll(() => vc(a, (v) => v.combat.aim.locked), { timeout: 10000 }).toBe(true);
  const aim = await vc(a, (v) => v.combat.aim);
  expect(aim).toMatchObject({ visible: true, locked: true, target: bId });
  await expect(a.locator('#aimDot')).toHaveClass(/lock/);
  const vw = a.viewportSize()!;
  expect(aim.x).toBeGreaterThan(vw.width * 0.3); expect(aim.x).toBeLessThan(vw.width * 0.7);   // on Bharat, who is straight ahead
  await a.screenshot({ path: 'test-results/aim-lock.png' });
  await a.evaluate(() => (window as any).__vc.setYaw(Math.PI / 2));                             // look away
  await expect.poll(() => vc(a, (v) => v.combat.aim.locked), { timeout: 10000 }).toBe(false);
  expect(await vc(a, (v) => v.combat.aim.visible)).toBe(true);
  await expect(a.locator('#aimDot')).not.toHaveClass(/lock/);
  await a.evaluate(() => (window as any).__vc.combat.weapon('fists'));
  await expect(a.locator('#aimDot')).toBeHidden();
  await a.evaluate(() => (window as any).__vc.combat.weapon('sniper'));
  await expect(a.locator('#aimDot')).toBeVisible();
  await a.evaluate(() => (window as any).__vc.teleport(0, -6, 0));                              // safe zone
  await expect(a.locator('#aimDot')).toBeHidden();
  await close(a, b);
});

