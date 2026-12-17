import { test, expect, Browser, Page } from '@playwright/test';

async function player(browser: Browser, name: string): Promise<Page> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript((n) => {
    if (!localStorage.getItem('vc.profile.v1')) localStorage.setItem('vc.profile.v1', JSON.stringify({ avatar: { name: n, age: 27, gender: 'female' }, vehicle: 'walk' }));
  }, name);
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__vc?.online && (window as any).__vc.id);
  return page;
}
const players = (p: Page) => p.evaluate(() => (window as any).__vc.players());
const near = async (a: Page, b: Page, dx = 6) => {
  const id = await b.evaluate(() => (window as any).__vc.id);
  await a.evaluate(() => (window as any).__vc.teleport(-20, -20));
  await b.evaluate((d) => (window as any).__vc.teleport(-20 + d, -20), dx);
  return id as string;
};

test('everyone joins the same city and can see each other', async ({ browser }) => {
  const a = await player(browser, 'Alice'), b = await player(browser, 'Bob');
  await expect.poll(async () => (await players(a)).map((p: any) => p.name)).toEqual(['Bob']);
  await expect.poll(async () => (await players(b)).map((p: any) => p.name)).toEqual(['Alice']);
  const bob = (await players(a))[0];
  expect(bob).toMatchObject({ age: 27, gender: 'female' });
  await expect(a.locator('#count')).toHaveText('2');
  await a.context().close(); await b.context().close();
});

test('movement is visible to others', async ({ browser }) => {
  const a = await player(browser, 'Alice'), b = await player(browser, 'Bob');
  const bobId = await near(a, b, 8);
  await expect.poll(async () => { const p = (await players(a)).find((x: any) => x.id === bobId); return p && Math.round(p.x); }, { timeout: 10000 }).toBe(-12);
  await b.evaluate(() => (window as any).__vc.teleport(40, 40));
  await expect.poll(async () => Math.round((await players(a))[0].z), { timeout: 10000 }).toBe(40);
  await a.context().close(); await b.context().close();
});

test('vehicle and avatar edits sync to others', async ({ browser }) => {
  const a = await player(browser, 'Alice'), b = await player(browser, 'Bob');
  await b.keyboard.press('5');
  await expect.poll(async () => (await players(a))[0]?.v, { timeout: 10000 }).toBe('car');
  await b.click('#me'); await b.fill('#ed-name', 'Robert');
  await expect.poll(async () => (await players(a))[0]?.name, { timeout: 10000 }).toBe('Robert');
  await a.context().close(); await b.context().close();
});

test('leaving removes the player', async ({ browser }) => {
  const a = await player(browser, 'Alice'), b = await player(browser, 'Bob');
  await expect(a.locator('#count')).toHaveText('2');
  await b.context().close();
  await expect(a.locator('#count')).toHaveText('1', { timeout: 10000 });
  expect(await players(a)).toEqual([]);
  await a.context().close();
});

test('minimap shows only nearby people; people panel lists distance', async ({ browser }) => {
  const a = await player(browser, 'Alice'), b = await player(browser, 'Bob');
  await near(a, b, 10);
  await expect.poll(() => a.evaluate(() => (window as any).__vc.minimapCount), { timeout: 10000 }).toBe(1);
  await a.click('#btnPeople');
  await expect(a.locator('#panel .item')).toContainText('Bob');
  await expect(a.locator('#panel .item')).toContainText('10 m');
  await a.screenshot({ path: 'test-results/people.png' });
  await b.evaluate(() => (window as any).__vc.teleport(90, 90));
  await expect.poll(() => a.evaluate(() => (window as any).__vc.minimapCount), { timeout: 10000 }).toBe(0);
  await expect(a.locator('#panel .item')).toContainText('Bob');
  await a.context().close(); await b.context().close();
});
