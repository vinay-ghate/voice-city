import { test, expect, Browser, Page } from '@playwright/test';

async function player(browser: Browser, name: string, path = '/'): Promise<Page> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript((n) => {
    if (!localStorage.getItem('vc.profile.v1')) localStorage.setItem('vc.profile.v1', JSON.stringify({ avatar: { name: n, age: 27, gender: 'female' }, vehicle: 'walk' }));
  }, name);
  await page.goto(path);
  await page.waitForFunction(() => (window as any).__vc?.online && (window as any).__vc.id);
  return page;
}
const names = (p: Page) => p.evaluate(() => (window as any).__vc.players().map((x: any) => x.name).sort());
const room = (p: Page) => p.evaluate(() => (window as any).__vc.room.current);
const tag = () => Math.random().toString(36).slice(2, 8);

test('create a private room, share the code, and only people with the code are in it', async ({ browser }) => {
  test.slow();                                   // four browsers rendering 3D at once
  const t = tag();
  const ann = await player(browser, `Ann ${t}`), pat = await player(browser, `Pat ${t}`), bob = await player(browser, `Bob ${t}`);
  await expect(ann.locator('#btnRoom')).toHaveText('Public');
  await expect.poll(() => names(pat)).toContain(`Ann ${t}`);

  // Ann creates a room from the Rooms panel
  await ann.locator('#btnRoom').click();
  await expect(ann.locator('#room-here')).toContainText('public city');
  await ann.locator('#room-create').click();
  await expect.poll(async () => (await room(ann)).kind).toBe('private');
  const code: string = (await room(ann)).code;
  expect(code).toMatch(/^[A-Z2-9]{5}$/);
  await expect(ann.locator('#room-code')).toHaveText(code);
  await expect(ann.locator('#btnRoom')).toHaveText(`Room ${code}`);
  expect(new URL(ann.url()).searchParams.get('room')).toBe(code);
  expect(await ann.evaluate(() => (window as any).__vc.room.link)).toMatch(new RegExp(`\\?room=${code}$`));
  await expect.poll(() => names(ann)).toEqual([]);                  // nobody else in the new room yet
  await expect.poll(() => names(pat)).not.toContain(`Ann ${t}`);   // she left the public city

  // Bob types the code (lower case, with a dash) and joins her
  await bob.locator('#btnRoom').click();
  await bob.locator('#room-code-input').fill(`${code.slice(0, 2).toLowerCase()}-${code.slice(2).toLowerCase()}`);
  await bob.locator('#room-join').click();
  await expect.poll(async () => (await room(bob)).code).toBe(code);
  await expect.poll(() => names(ann)).toEqual([`Bob ${t}`]);
  await expect.poll(() => names(bob)).toEqual([`Ann ${t}`]);
  await expect.poll(() => names(pat)).not.toContain(`Bob ${t}`);

  // chat stays inside the room
  await bob.locator('#btnChat').click();
  await bob.locator('.chat-form input').fill(`room only ${t}`);
  await bob.locator('.chat-form input').press('Enter');
  await expect.poll(() => ann.evaluate(() => (window as any).__vc.chat.messages.map((m: any) => m.text))).toContain(`room only ${t}`);
  // Pat's own public message comes back after anything sent to her before it, so then we know she never got Bob's
  await pat.locator('#btnChat').click();
  await pat.locator('.chat-form input').fill(`public ${t}`);
  await pat.locator('.chat-form input').press('Enter');
  await expect.poll(() => pat.evaluate(() => (window as any).__vc.chat.messages.map((m: any) => m.text))).toContain(`public ${t}`);
  expect(await ann.evaluate(() => (window as any).__vc.chat.messages.map((m: any) => m.text))).not.toContain(`public ${t}`);
  expect(await pat.evaluate(() => (window as any).__vc.chat.messages.map((m: any) => m.text))).not.toContain(`room only ${t}`);

  // the invite link takes a third person straight in, and a reload keeps you in the room
  const cy = await player(browser, `Cy ${t}`, `/?room=${code}`);
  await expect.poll(async () => (await room(cy)).code).toBe(code);
  await expect.poll(() => names(cy)).toEqual([`Ann ${t}`, `Bob ${t}`]);
  await cy.reload();
  await cy.waitForFunction(() => (window as any).__vc?.online && (window as any).__vc.id);
  await expect.poll(async () => (await room(cy)).code).toBe(code);

  // back to the public city
  await ann.locator('#room-public').click();
  await expect.poll(async () => (await room(ann)).kind).toBe('public');
  await expect(ann.locator('#btnRoom')).toHaveText('Public');
  expect(new URL(ann.url()).searchParams.get('room')).toBeNull();
  await expect.poll(() => names(ann)).toContain(`Pat ${t}`);
  await expect.poll(() => names(bob)).toEqual([`Cy ${t}`]);
  for (const p of [ann, pat, bob, cy]) await p.context().close();
});

test('a wrong code says so and keeps you where you are; a bad invite link lands in the public city', async ({ browser }) => {
  const a = await player(browser, `Wrong ${tag()}`);
  await a.locator('#btnRoom').click();
  await a.locator('#room-code-input').fill('ABC');
  await a.locator('#room-join').click();
  await expect(a.locator('#toast')).toContainText('5 letters');
  await a.locator('#room-code-input').fill('ZZZZZ');
  await a.locator('#room-join').click();
  await expect(a.locator('#toast')).toContainText('No room with code ZZZZZ');
  await expect(a.locator('#room-join')).toBeEnabled();
  expect((await room(a)).kind).toBe('public');
  await a.context().close();

  const b = await player(browser, `Lost ${tag()}`, '/?room=ZZZZZ');
  await expect(b.locator('#toast')).toContainText('No room with code ZZZZZ');
  expect((await room(b)).kind).toBe('public');
  await b.context().close();
});
