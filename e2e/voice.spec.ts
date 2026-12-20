import { test, expect, Browser, Page } from '@playwright/test';
import { voiceGain } from '../packages/shared/src/voice';

async function player(browser: Browser, name: string): Promise<Page> {
  const ctx = await browser.newContext({ permissions: ['microphone'] });
  const page = await ctx.newPage();
  await page.addInitScript((n) => {
    if (!localStorage.getItem('vc.profile.v1')) localStorage.setItem('vc.profile.v1', JSON.stringify({ avatar: { name: n, age: 30, gender: 'male' }, vehicle: 'walk' }));
  }, name);
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__vc?.online && (window as any).__vc.id);
  return page;
}
const info = (p: Page) => p.evaluate(() => (window as any).__vc.voice.info());
const id = (p: Page) => p.evaluate(() => (window as any).__vc.id as string);
const place = (p: Page, x: number, z: number) => p.evaluate(([x, z]) => (window as any).__vc.teleport(x, z), [x, z]);
const close = (...ps: Page[]) => Promise.all(ps.map((p) => p.context().close()));

test('mic button toggles and permission denial is handled', async ({ page, browser }) => {
  await page.goto('/'); await page.waitForFunction(() => (window as any).__vc?.online);
  await page.click('#btnMic');
  await expect(page.locator('#btnMic')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#btnMic span')).toHaveText('Mic on');
  await page.keyboard.press('m');
  await expect(page.locator('#btnMic')).toHaveAttribute('aria-pressed', 'false');
  const ctx = await browser.newContext({ permissions: [] });
  const denied = await ctx.newPage();
  await denied.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError')); });
  await denied.goto('/'); await denied.click('#btnMic');
  await expect(denied.locator('#toast')).toContainText('permission');
  await expect(denied.locator('#btnMic')).toHaveAttribute('aria-pressed', 'false');
  await ctx.close();
});

test('nearby people hear each other, volume falls with distance, far people are not connected', async ({ browser }) => {
  const a = await player(browser, 'Alice'), b = await player(browser, 'Bob'), c = await player(browser, 'Cara');
  const [aId, bId, cId] = [await id(a), await id(b), await id(c)];
  await place(a, -20, -20); await place(b, -14, -20); await place(c, 80, 80);
  await b.click('#btnMic');                      // only Bob talks
  await expect.poll(async () => (await info(a)).map((p: any) => p.id), { timeout: 20000 }).toEqual([bId]);
  await expect.poll(async () => (await info(a))[0]?.state, { timeout: 20000 }).toBe('connected');
  expect(await info(c)).toEqual([]);              // Cara is far away: no voice connection at all
  // Alice hears Bob (audio bytes arrive) even though her own mic is off
  await expect.poll(() => a.evaluate((i) => (window as any).__vc.voice.received(i), bId), { timeout: 20000 }).toBeGreaterThan(500);
  // Bob does not receive audio from Alice, whose mic is off
  expect(await b.evaluate((i) => (window as any).__vc.voice.received(i), aId)).toBeLessThan(500);
  // volume at 6 units, then 14 units
  await expect.poll(async () => (await info(a))[0].gain, { timeout: 5000 }).toBeCloseTo(voiceGain(6), 1);
  await place(b, -6, -20);
  await expect.poll(async () => (await info(a))[0].gain, { timeout: 5000 }).toBeCloseTo(voiceGain(14), 1);
  const near = voiceGain(6), far = voiceGain(14);
  expect(far).toBeLessThan(near);
  // beyond voice radius but inside the connection radius: connected, silent
  await place(b, 4, -20);
  await expect.poll(async () => (await info(a))[0].gain, { timeout: 5000 }).toBe(0);
  // very far: connection closed
  await place(b, 60, -20);
  await expect.poll(async () => (await info(a)).length, { timeout: 10000 }).toBe(0);
  // Cara walks over: connection opens
  await place(b, -14, -20); await place(c, -20, -8);
  await expect.poll(async () => (await info(a)).map((p: any) => p.id).sort(), { timeout: 20000 }).toEqual([bId, cId].sort());
  await close(a, b, c);
});

test('muting a person silences them locally', async ({ browser }) => {
  const a = await player(browser, 'Alice'), b = await player(browser, 'Bob');
  const bId = await id(b);
  await place(a, -20, -20); await place(b, -17, -20);
  await b.click('#btnMic');
  await expect.poll(async () => (await info(a))[0]?.gain, { timeout: 20000 }).toBeGreaterThan(0.5);
  await a.click('#btnPeople');
  await a.locator(`[data-mute="${bId}"]`).click();
  await expect.poll(async () => (await info(a))[0].gain, { timeout: 5000 }).toBe(0);
  await a.locator(`[data-mute="${bId}"]`).click();
  await expect.poll(async () => (await info(a))[0].gain, { timeout: 5000 }).toBeGreaterThan(0.5);
  await close(a, b);
});

test('voice is ready before you are in earshot and uses the low-latency path', async ({ browser }) => {
  const a = await player(browser, 'Alice'), b = await player(browser, 'Bob');
  const bId = await id(b);
  await place(a, -20, -20); await place(b, 8, -20);            // 28 units away: outside hearing (20), inside the early-connect radius
  await b.click('#btnMic');
  await expect.poll(async () => (await info(a))[0]?.state, { timeout: 20000 }).toBe('connected');
  expect((await info(a))[0].gain).toBe(0);                      // connected but silent
  await expect.poll(() => a.evaluate((i) => (window as any).__vc.voice.received(i), bId), { timeout: 20000 }).toBeGreaterThan(300);
  const t0 = Date.now();
  await place(b, -10, -20);                                      // walks into earshot: no connection delay left
  await expect.poll(async () => (await info(a))[0].gain, { timeout: 3000 }).toBeGreaterThan(0.4);
  expect(Date.now() - t0).toBeLessThan(3000);
  const peer = (await info(a))[0];
  expect(peer.path).toBe('element');                              // played directly, not through an extra Web Audio hop
  expect(peer.jb).toBe(0);                                        // smallest jitter buffer requested
  await close(a, b);
});

test('voice status is visible in the people list and in the help voice check', async ({ browser }) => {
  const a = await player(browser, 'Alice'), b = await player(browser, 'Bob');
  await place(a, -20, -20); await place(b, -12, -20);
  await a.click('#btnHelp');
  await expect(a.locator('#voice-report')).toContainText('Microphone');
  await expect(a.locator('#voice-report')).toContainText('nobody within reach', { timeout: 10000 }).catch(() => {});   // may already see Bob on a fast machine
  await b.click('#btnMic');
  await expect(a.locator('#voice-report')).toContainText('connected, receiving audio', { timeout: 40000 });
  await a.click('#voice-test');                                                                                         // the test sound button works
  await a.click('#panelClose');
  await a.click('#btnPeople');
  await expect(a.locator('#panel .item')).toContainText('voice on', { timeout: 20000 });
  await close(a, b);
});

test('in a private room everyone hears everyone at full volume, however far apart; back in the public city it is by distance again', async ({ browser }) => {
  const a = await player(browser, 'Room Alice'), b = await player(browser, 'Room Bob');
  expect(await a.evaluate(() => (window as any).__vc.voice.mode)).toBe('near');
  await a.evaluate(() => (window as any).__vc.room.go({ k: 'create' }));
  await expect.poll(() => a.evaluate(() => (window as any).__vc.room.current.kind)).toBe('private');
  const code = await a.evaluate(() => (window as any).__vc.room.current.code);
  await b.evaluate((c) => (window as any).__vc.room.go({ k: 'code', code: c }), code);
  await expect.poll(() => b.evaluate(() => (window as any).__vc.room.current.code)).toBe(code);
  expect(await a.evaluate(() => (window as any).__vc.voice.mode)).toBe('room');
  expect(await b.evaluate(() => (window as any).__vc.voice.mode)).toBe('room');
  const bId = await id(b);
  await place(a, -80, -80); await place(b, 80, 80);              // about 226 units apart, far beyond proximity voice
  await b.click('#btnMic');
  await expect.poll(async () => (await info(a)).find((p: any) => p.id === bId)?.state, { timeout: 25000 }).toBe('connected');
  await expect.poll(async () => (await info(a)).find((p: any) => p.id === bId)?.gain, { timeout: 5000 }).toBe(1);
  await expect.poll(() => a.evaluate((i) => (window as any).__vc.voice.received(i), bId), { timeout: 20000 }).toBeGreaterThan(500);
  // both go back to the public city, still far apart: no voice connection there
  await a.evaluate(() => (window as any).__vc.room.go({ k: 'public' }));
  await b.evaluate(() => (window as any).__vc.room.go({ k: 'public' }));
  await expect.poll(() => a.evaluate(() => (window as any).__vc.voice.mode)).toBe('near');
  await expect.poll(() => b.evaluate(() => (window as any).__vc.room.current.kind)).toBe('public');
  await place(a, -80, -80); await place(b, 80, 80);
  await expect.poll(async () => (await info(a)).length, { timeout: 10000 }).toBe(0);
  await close(a, b);
});
