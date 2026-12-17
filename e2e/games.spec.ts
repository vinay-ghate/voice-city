import { test, expect, Browser, Page } from '@playwright/test';

async function player(browser: Browser, name: string): Promise<Page> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript((n) => {
    if (!localStorage.getItem('vc.profile.v1')) localStorage.setItem('vc.profile.v1', JSON.stringify({ avatar: { name: n, age: 30, gender: 'female' }, vehicle: 'walk' }));
  }, name);
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__vc?.online && (window as any).__vc.id);
  return page;
}
const close = (...ps: Page[]) => Promise.all(ps.map((p) => p.context().close()));

test('lobby: create, join, start requires enough players', async ({ browser }) => {
  const a = await player(browser, 'Alice'), b = await player(browser, 'Bob');
  await a.click('#btnGames');
  await a.click('#g-create-ludo');
  await expect(a.locator('#g-start')).toBeDisabled();
  await b.click('#btnGames');
  await b.locator('[data-join]').click();
  await expect(a.locator('#panel .item')).toHaveCount(2);
  await expect(a.locator('#g-start')).toBeEnabled();
  await expect(b.locator('#g-start')).toHaveCount(0);   // only the host can start
  await close(a, b);
});

test('ludo: roll dice and move tokens, turns alternate', async ({ browser }) => {
  const a = await player(browser, 'Alice'), b = await player(browser, 'Bob');
  await a.click('#btnGames'); await a.click('#g-create-ludo');
  await b.click('#btnGames'); await b.locator('[data-join]').click();
  await a.click('#g-start');
  await expect(a.locator('#ludo-board')).toBeVisible();
  await expect(b.locator('#ludo-board')).toBeVisible();
  await expect(a.locator('#ludo-board .tok')).toHaveCount(8);
  await expect(a.locator('#ludo-status')).toContainText('Your turn');
  await expect(b.locator('#ludo-status')).toContainText("Alice's turn");
  await expect(b.locator('#ludo-roll')).toBeDisabled();
  await a.screenshot({ path: 'test-results/ludo.png' });
  // play until Bob has had a turn
  let bobMoved = false;
  for (let i = 0; i < 60 && !bobMoved; i++) {
    for (const p of [a, b]) {
      // the panel re-renders on every game update, so a click can race with it: just retry on the next pass
      if (await p.locator('#ludo-roll').isEnabled()) { await p.click('#ludo-roll', { timeout: 1500 }).catch(() => {}); await p.waitForTimeout(120); }
      const can = p.locator('.tok.can').first();
      if (await can.count()) { const ok = await can.click({ timeout: 1500 }).then(() => true, () => false); await p.waitForTimeout(120); if (ok && p === b) bobMoved = true; }
    }
    await a.waitForTimeout(60);
  }
  expect(bobMoved).toBe(true);
  const state = await a.evaluate(() => (window as any).__vc.games.find((g: any) => g.ludo)?.ludo);
  expect(state.tokens.flat().some((p: number) => p !== -1)).toBe(true);
  await close(a, b);
});

test('tag: it player tags a nearby player, scores and chip show', async ({ browser }) => {
  const a = await player(browser, 'Alice'), b = await player(browser, 'Bob');
  await a.evaluate(() => (window as any).__vc.teleport(-20, -20));
  await b.evaluate(() => (window as any).__vc.teleport(40, 40));
  await a.click('#btnGames'); await a.click('#g-create-tag');
  await b.click('#btnGames'); await b.locator('[data-join]').click();
  await a.click('#g-start');
  await expect(a.locator('#gamechip')).toContainText('is it');
  const itBefore = await a.evaluate(() => (window as any).__vc.games.find((g: any) => g.tag)?.tag.it);
  const aId = await a.evaluate(() => (window as any).__vc.id);
  const it = itBefore === aId ? a : b, other = itBefore === aId ? b : a;
  await other.evaluate(() => (window as any).__vc.teleport(-60, -60));
  await it.evaluate(() => (window as any).__vc.teleport(-61, -60));
  await expect.poll(async () => (await a.evaluate(() => (window as any).__vc.games.find((g: any) => g.tag)?.tag.it)) !== itBefore, { timeout: 10000 }).toBe(true);
  await expect(a.locator('#panel')).toContainText('safe');
  await a.screenshot({ path: 'test-results/tag.png' });
  await a.click('#g-leave');
  await expect(a.locator('#g-create-tag')).toBeVisible();
  await close(a, b);
});

