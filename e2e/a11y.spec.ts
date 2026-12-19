import { expect, test } from '@playwright/test';
import { card, currentKey, expectNoErrors, nav, openWith, pageErrors, saved } from './helpers';

test.describe('accessibility', () => {
  test('high contrast theme, bold text and text up to 300%', async ({ page }) => {
    const errors = pageErrors(page);
    await openWith(page, { settings: { lang: 'en', theme: 'contrast', boldText: true, fontScale: 3 }, place: { book: 'JHN', ch: 1, v: 1 } });
    const text = card(page, '1:1').locator('.text');
    await expect(text).toBeVisible();
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(0, 0, 0)');
    expect(await text.evaluate((el) => getComputedStyle(el).color)).toBe('rgb(255, 255, 255)');
    expect(await text.evaluate((el) => getComputedStyle(el).fontWeight)).toBe('700');
    expect(await text.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThan(40);
    // a long verse at this size scrolls inside its card; the buttons stay on screen
    await expect(card(page, '1:1').locator('.actions .verse')).toBeInViewport();
    await expectNoErrors(errors);
  });

  test('larger buttons and menus: the reader, a footnote and a sheet still fit', async ({ page }) => {
    await openWith(page, { settings: { lang: 'en', uiScale: 1.5 }, place: { book: 'JHN', ch: 1, v: 1 } });
    const c = card(page, '1:1');
    const pill = page.locator('.pill.title');
    expect((await pill.boundingBox())!.height).toBeGreaterThan(50); // 38px at 100%
    await expect(page.locator('nav.bottom')).toBeInViewport({ ratio: 1 });
    await expect(c.locator('.actions .verse')).toHaveText('Explain verse');
    expect(await c.locator('.actions .verse span').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    for (const b of await page.locator('.top .pill').all()) await expect(b).toBeInViewport({ ratio: 1 });
    await c.locator('.marker').first().click();
    await expect(page.locator('.pop')).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
    await page.locator('.feed').evaluate((f) => f.scrollBy({ top: f.clientHeight }));
    await expect.poll(() => currentKey(page)).toBe('1:2');
    await pill.click();
    await expect(page.locator('.sheet')).toBeInViewport({ ratio: 1 });
  });

  test('Settings offers the theme, the sizes and bold text', async ({ page }) => {
    await openWith(page, { settings: { lang: 'en' } });
    await nav(page, 4);
    await page.locator('.swatch', { hasText: 'High contrast' }).click();
    await page.locator('.uisize button', { hasText: '130%' }).click();
    await page.locator('.sw-row', { hasText: 'Bold text' }).click();
    await expect(page.locator('input[aria-label="Text size"]')).toHaveAttribute('max', '3');
    const s = (await saved(page)).settings!;
    expect(s).toMatchObject({ theme: 'contrast', uiScale: 1.3, boldText: true });
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).zoom)).toBe('1.3');
  });

  test('keyboard: arrows move verse by verse, a dialog keeps and returns the focus', async ({ page }) => {
    await openWith(page, { settings: { lang: 'en' }, place: { book: 'JHN', ch: 1, v: 1 } });
    await expect(card(page, '1:1').locator('.text')).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => currentKey(page)).toBe('1:2');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowUp');
    await expect.poll(() => currentKey(page)).toBe('1:2');
    // a screen reader hears where the reader is
    await expect(page.locator('.reader [aria-live]')).toHaveText(/ 1:2$/);

    const pill = page.locator('.pill.title');
    await pill.focus();
    await page.keyboard.press('Enter');
    const sheet = page.locator('.sheet[role=dialog]');
    await expect(sheet).toBeVisible();
    expect(await page.evaluate(() => !!document.activeElement?.closest('.sheet'))).toBe(true);
    for (let i = 0; i < 40; i++) await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('.sheet'))).toBe(true);
    await page.keyboard.press('Shift+Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('.sheet'))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(pill).toBeFocused();
  });

  test('a screen reader skips the empty cards far from the screen', async ({ page }) => {
    await openWith(page, { settings: { lang: 'en' }, place: { book: 'PSA', ch: 119, v: 100 } });
    await expect(card(page, '119:100').locator('.text')).toBeVisible();
    await expect(card(page, '119:100')).not.toHaveAttribute('aria-hidden', 'true');
    await expect(card(page, '119:102')).not.toHaveAttribute('aria-hidden', 'true');
    await expect(card(page, '119:120')).toHaveAttribute('aria-hidden', 'true');
    await expect(card(page, '1:1')).toHaveAttribute('aria-hidden', 'true');
    expect(await page.locator('.card:not([aria-hidden]) .text').count()).toBeLessThan(9);
  });
});
