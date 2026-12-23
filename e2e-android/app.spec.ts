import { expect, test } from '@playwright/test';
import { card, expectNoErrors, nav, openWith, pageErrors } from '../e2e/helpers';

// The web part of the Android app (dist-android/): the Bibles in
// android/bibles.json and nothing else, no service worker, no browser wording.
test.describe('Android app build', () => {
  test('carries Tamil IRV and the ULT, offers the ESV online, and nothing else', async ({ page }) => {
    const errors = pageErrors(page);
    await openWith(page, { place: { book: 'JHN', ch: 3, v: 16 } });
    await expect(card(page, '3:16').locator('.text')).toHaveAttribute('lang', 'ta');
    await page.locator('.pill.tr').click();
    const items = page.locator('[role=dialog] [role=radio] .nm');
    await expect(items).toHaveCount(3);
    await expect(items).toContainText(['தமிழ்', 'ULT', 'ESV']);
    // the ULT is inside the app too
    await page.locator('[role=dialog] [role=radio]').nth(1).click();
    await expect(card(page, '3:16').locator('.text')).toHaveAttribute('lang', 'en');
    await expect(card(page, '3:16').locator('.text')).toContainText('God');
    await expectNoErrors(errors);
  });

  test('leaves the other translations and their study helps out of the app', async ({ page }) => {
    await openWith(page, {});
    const got = await page.evaluate(async () => {
      const there = async (path: string) => {
        const r = await fetch(path);
        return r.ok && !/text\/html/.test(r.headers.get('content-type') ?? '');
      };
      return {
        tamil: await there('data/ta-irv/books/JHN.json'),
        ult: await there('data/en-ult/books/JHN.json'),
        tamilHelps: await there('data/helps/ta/tw/index.json'),
        hindi: await there('data/hi-irv/manifest.json'),
        hindiHelps: await there('data/helps/hi/tw/index.json'),
        helpsIndex: Object.keys(await (await fetch('data/helps/index.json')).json()),
      };
    });
    expect(got).toEqual({ tamil: true, ult: true, tamilHelps: true, hindi: false, hindiHelps: false, helpsIndex: ['ta'] });
  });

  test('has no service worker and no "install from the browser" row; it is ready offline', async ({ page }) => {
    await openWith(page, { settings: { lang: 'en' } });
    await expect(card(page, '1:1').locator('.text')).toBeVisible();
    expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
    await nav(page, 4);
    const settings = page.locator('.settings');
    await expect(settings).toContainText('Ready to read offline');
    await expect(settings).not.toContainText('Install as an app');
  });

  test('a TV link made in the app points to the website', async ({ page }) => {
    await openWith(page, { place: { book: 'PSA', ch: 23, v: 1 } });
    const c = card(page, '23:1');
    await c.locator('.rail button[aria-expanded]').click();
    await c.locator('.menu button').last().click();
    const sheet = page.locator('[role=dialog]');
    await sheet.locator('button.row').last().click();
    const link = await sheet.locator('.qrrow .link').innerText();
    expect(link.startsWith('https://selvabenz.github.io/suvadi/?')).toBe(true);
    expect(new URL(link).searchParams.get('ref')).toBe('PSA.23.1');
  });
});
