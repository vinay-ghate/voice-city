import type { Page } from '@playwright/test';

/**
 * Headless test browsers cannot really go full screen or rotate, so stand in for the browser:
 * requestFullscreen works (and is counted), orientation.lock is recorded. With noFullscreen the page behaves like
 * iPhone Safari, which has no full screen for pages.
 */
export async function fakeScreen(page: Page, opts: { noFullscreen?: boolean } = {}) {
  await page.addInitScript((noFs) => {
    const w = window as unknown as { __fsCalls: number; __locks: string[] };
    w.__fsCalls = 0; w.__locks = [];
    let fs: Element | null = null;
    Object.defineProperty(Document.prototype, 'fullscreenElement', { configurable: true, get() { return fs; } });
    if (noFs) {
      Object.defineProperty(Element.prototype, 'requestFullscreen', { configurable: true, value: undefined });
      Object.defineProperty(Element.prototype, 'webkitRequestFullscreen', { configurable: true, value: undefined });
    } else {
      Element.prototype.requestFullscreen = function () { w.__fsCalls++; fs = document.documentElement; document.dispatchEvent(new Event('fullscreenchange')); return Promise.resolve(); };
      document.exitFullscreen = function () { fs = null; document.dispatchEvent(new Event('fullscreenchange')); return Promise.resolve(); };
    }
    const o = screen.orientation as ScreenOrientation & { lock?: (x: string) => Promise<void> };
    if (o) o.lock = (x: string) => { w.__locks.push(x); return Promise.resolve(); };
  }, !!opts.noFullscreen);
}

/** Tap through the full-screen screen, as a player would. */
export async function passGate(page: Page) {
  await page.locator('#gateButton').tap();
  await page.waitForFunction(() => (window as any).__vc?.gate === 'none');
}
