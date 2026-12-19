import { test, expect } from '@playwright/test';

test('Help has an About section with the creator, links and version', async ({ page }) => {
  await page.goto('/'); await page.waitForFunction(() => !!(window as any).__vc);
  await page.click('#btnHelp');
  const about = page.locator('#about-box');
  await about.scrollIntoViewIfNeeded();
  await expect(page.locator('#about')).toHaveText('About');
  await expect(about).toContainText('Made by Vinay Ghate');
  await expect(about).toContainText('Voice City');
  await expect(about).toContainText('No accounts');
  const links = about.locator('a');
  await expect(links).toHaveCount(3);
  expect(await links.evaluateAll((a) => a.map((x) => ({ href: (x as HTMLAnchorElement).href, target: x.getAttribute('target'), rel: x.getAttribute('rel') })))).toEqual([
    { href: 'https://github.com/vinay-ghate/voice-city', target: '_blank', rel: 'noopener noreferrer' },
    { href: 'https://v1nay.is-a.dev/', target: '_blank', rel: 'noopener noreferrer' },
    { href: 'https://github.com/vinay-ghate', target: '_blank', rel: 'noopener noreferrer' },
  ]);
  await expect(page.locator('#about-version')).toHaveText(/^Version 1\.0\.0 \u00b7 built \d{4}-\d{2}-\d{2}$/);
  await about.screenshot({ path: 'test-results/about.png' });
});
