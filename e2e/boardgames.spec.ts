import { test, expect, Browser, Page } from '@playwright/test';
import { RACE_POINTS, LADDERS, SNAKES } from '../packages/shared/src/index';

async function player(browser: Browser, name: string): Promise<Page> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript((n) => { if (!localStorage.getItem('vc.profile.v1')) localStorage.setItem('vc.profile.v1', JSON.stringify({ avatar: { name: n, age: 30, gender: 'male' }, vehicle: 'walk' })); }, name);
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__vc?.online && (window as any).__vc.id);
  return page;
}
const close = (...ps: Page[]) => Promise.all(ps.map((p) => p.context().close()));
async function lobby(a: Page, b: Page, kind: string) {
  await a.click('#btnGames'); await a.click(`#g-create-${kind}`);
  await b.click('#btnGames'); await b.locator('[data-join]').click();
  await expect(a.locator('#g-start')).toBeEnabled();
  await a.click('#g-start');
}
const game = (p: Page, key: string) => p.evaluate((k) => (window as any).__vc.games.find((g: any) => g[k])?.[k], key);

test('the games list offers every game', async ({ browser }) => {
  const a = await player(browser, 'Asha');
  await a.click('#btnGames');
  for (const k of ['tag', 'ludo', 'tictactoe', 'connect4', 'snakes', 'race']) await expect(a.locator(`#g-create-${k}`)).toBeVisible();
  await close(a);
});

test('tic-tac-toe: two players alternate and a winner is declared', async ({ browser }) => {
  const a = await player(browser, 'Asha'), b = await player(browser, 'Bharat');
  await lobby(a, b, 'tictactoe');
  const click = async (p: Page, n: number) => { const btn = p.locator(`#grid-board button[data-n="${n}"]`); await expect(btn).toBeEnabled({ timeout: 10000 }); await btn.click(); };
  await expect(b.locator('#grid-board button[data-n="0"]')).toBeDisabled();      // not Bharat's turn
  await click(a, 0); await click(b, 3); await click(a, 1); await click(b, 4); await click(a, 2);
  await expect(a.locator('#grid-status')).toContainText('Winner: Asha');
  await expect(b.locator('#grid-status')).toContainText('Winner: Asha');
  await expect(b.locator('#gamechip')).toContainText('Winner: Asha');
  await a.screenshot({ path: 'test-results/tictactoe.png' });
  await close(a, b);
});

test('connect four: pieces drop and four in a column wins', async ({ browser }) => {
  const a = await player(browser, 'Asha'), b = await player(browser, 'Bharat');
  await lobby(a, b, 'connect4');
  const drop = async (p: Page, n: number) => { const btn = p.locator(`.c4-drops button[data-n="${n}"]`); await expect(btn).toBeEnabled({ timeout: 10000 }); await btn.click(); };
  for (const [p, c] of [[a, 0], [b, 1], [a, 0], [b, 1], [a, 0], [b, 1], [a, 0]] as [Page, number][]) await drop(p, c);
  await expect(b.locator('#grid-status')).toContainText('Winner: Asha');
  await expect.poll(async () => (await game(a, 'grid')).winner, { timeout: 10000 }).toBe(0);   // Asha's own copy catches up
  const g = await game(a, 'grid');
  expect(g.cells[5 * 7]).toBe(0); expect(g.cells[2 * 7]).toBe(0); expect(g.line.length).toBeGreaterThanOrEqual(4);
  await a.screenshot({ path: 'test-results/connect4.png' });
  await close(a, b);
});

test('snakes and ladders: roll moves your pawn, ladders and snakes apply', async ({ browser }) => {
  const a = await player(browser, 'Asha'), b = await player(browser, 'Bharat');
  await lobby(a, b, 'snakes');
  await expect(b.locator('#snakes-roll')).toBeDisabled();
  await a.click('#snakes-roll');
  await expect.poll(async () => (await game(a, 'snakes')).roll, { timeout: 10000 }).not.toBeNull();
  const s = await game(a, 'snakes');
  expect(s.pos[0]).toBe(LADDERS[s.roll] ?? SNAKES[s.roll] ?? s.roll);
  if (s.roll !== 6) await expect(b.locator('#snakes-roll')).toBeEnabled({ timeout: 10000 });
  await a.screenshot({ path: 'test-results/snakes.png' });
  await close(a, b);
});

test('race: reach checkpoints in order, marker follows, finishing wins', async ({ browser }) => {
  const a = await player(browser, 'Asha'), b = await player(browser, 'Bharat');
  await lobby(a, b, 'race');
  await expect.poll(() => a.evaluate(() => (window as any).__vc.raceTarget)).toEqual([...RACE_POINTS[0]]);
  await a.evaluate(([x, z]) => (window as any).__vc.teleport(x, z), RACE_POINTS[1]);          // out of order: does not count
  await a.waitForTimeout(800);
  expect((await game(a, 'race')).progress[await a.evaluate(() => (window as any).__vc.id)]).toBe(0);
  for (let i = 0; i < RACE_POINTS.length; i++) {
    await a.evaluate(([x, z]) => (window as any).__vc.teleport(x, z), RACE_POINTS[i]);
    if (i < RACE_POINTS.length - 1) await expect.poll(() => a.evaluate(() => (window as any).__vc.raceTarget), { timeout: 10000 }).toEqual([...RACE_POINTS[i + 1]]);
  }
  await expect(b.locator('#panel')).toContainText('Race over. Winner: Asha', { timeout: 10000 });
  await a.screenshot({ path: 'test-results/race.png' });
  await close(a, b);
});

