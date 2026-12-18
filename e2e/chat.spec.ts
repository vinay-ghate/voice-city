import { test, expect, Browser, Page } from '@playwright/test';

async function player(browser: Browser, name: string): Promise<Page> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript((n) => { if (!localStorage.getItem('vc.profile.v1')) localStorage.setItem('vc.profile.v1', JSON.stringify({ avatar: { name: n, age: 28, gender: 'female' }, vehicle: 'walk' })); }, name);
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__vc?.online && (window as any).__vc.id);
  return page;
}
const close = (...ps: Page[]) => Promise.all(ps.map((p) => p.context().close()));
const say = async (p: Page, text: string) => { await p.fill('#chat-input', text); await p.press('#chat-input', 'Enter'); };
// The server keeps recent chat for late joiners, so every test tags its own messages.
const tag = () => `t${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const rows = (p: Page, t: string) => p.locator('.chat-row', { hasText: t });

test('global chat: everyone hears, unread badge, replies, history for late joiners', async ({ browser }) => {
  const t = tag();
  const a = await player(browser, 'Asha'), b = await player(browser, 'Bharat');
  await a.click('#btnChat');
  await expect(a.locator('#chat-input')).toBeVisible();
  await say(a, `Namaste everyone! ${t}`);
  await expect(rows(a, t).and(a.locator('.mine'))).toContainText('Namaste everyone!');   // sender sees own line
  await expect(b.locator('#chatBadge')).toHaveText('1');                                  // Bharat has the panel closed
  await b.click('#btnChat');
  await expect(rows(b, t)).toContainText('Asha');
  await expect(b.locator('#chatBadge')).toBeHidden();
  await a.waitForTimeout(700);
  await say(b, `Namaste Asha, how are you? ${t}`);
  await expect(rows(a, t)).toHaveCount(2);
  await expect(rows(a, t).nth(1)).toContainText('Bharat');
  await a.screenshot({ path: 'test-results/chat.png' });
  const c = await player(browser, 'Chitra');                                               // joins later
  await c.click('#btnChat');
  await expect(rows(c, t)).toHaveCount(2);
  await expect(rows(c, t).first()).toContainText('Namaste everyone!');
  await close(a, b, c);
});

test('chat is shown as plain text, never as HTML', async ({ browser }) => {
  const t = tag();
  const a = await player(browser, 'Asha'), b = await player(browser, 'Bharat');
  await a.click('#btnChat'); await b.click('#btnChat');
  const evil = `<img src=x onerror="window.__pwned=1"><b>bold</b> ${t}`;
  await say(a, evil);
  await expect(rows(b, t).locator('.chat-text')).toHaveText(evil);
  expect(await b.locator('#chat-list img, .chat-text b').count()).toBe(0);
  expect(await b.evaluate(() => (window as any).__pwned)).toBeUndefined();
  await close(a, b);
});

test('chat flood is slowed down and long text is cut', async ({ browser }) => {
  const t = tag();
  const a = await player(browser, 'Asha'), b = await player(browser, 'Bharat');
  await a.click('#btnChat'); await b.click('#btnChat');
  await a.evaluate((t) => {
    const input = document.getElementById('chat-input') as HTMLInputElement, form = input.closest('form')!;
    for (const w of ['first', 'second', 'third']) { input.value = `${w} ${t}`; form.requestSubmit(); }
  }, t);
  await expect(a.locator('#toast')).toContainText('Slow down');
  await expect(rows(b, t)).toHaveCount(1);
  await expect(rows(b, t)).toContainText('first');
  await a.waitForTimeout(700);
  await a.evaluate(() => { (document.getElementById('chat-input') as HTMLInputElement).maxLength = 5000; });
  await say(a, 'y'.repeat(900));
  await expect(b.locator('.chat-text').last()).toHaveText('y'.repeat(200));
  await close(a, b);
});

test('Enter opens the chat when not typing, and typing does not move the character', async ({ browser }) => {
  const a = await player(browser, 'Asha');
  await a.keyboard.press('Enter');
  await expect(a.locator('#chat-input')).toBeFocused();
  const before = await a.evaluate(() => ({ x: (window as any).__vc.me.x, z: (window as any).__vc.me.z }));
  await a.keyboard.type('wasd wasd', { delay: 20 });
  await a.waitForTimeout(400);
  const after = await a.evaluate(() => ({ x: (window as any).__vc.me.x, z: (window as any).__vc.me.z }));
  expect(after).toEqual(before);
  await close(a);
});
