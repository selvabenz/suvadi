import { expect, test } from '@playwright/test';
import { card, currentKey, expectNoErrors, openWith, pageErrors } from './helpers';

test.describe('footnote and cross-reference popovers', () => {
  test('a footnote marker shows the footnote beside it', async ({ page }) => {
    const errors = pageErrors(page);
    await openWith(page, { settings: { lang: 'en' }, place: { book: 'JHN', ch: 1, v: 23 } });
    const c = card(page, '1:23');
    await c.locator('.marker.fn').click();
    const pop = page.locator('.pop');
    await expect(pop).toBeVisible();
    await expect(pop).toContainText('வழியை ஆயத்தம் செய்யுங்கள்');
    await expect(pop).toBeInViewport({ ratio: 1 });
    // the study sheet stays closed
    await expect(page.locator('.page')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(pop).toHaveCount(0);
    await expectNoErrors(errors);
  });

  test('a cross-reference marker shows the verse it points to, and goes there', async ({ page }) => {
    await openWith(page, { settings: { lang: 'en' }, place: { book: 'JHN', ch: 1, v: 23 } });
    const c = card(page, '1:23');
    await c.locator('.marker.x').click();
    const pop = page.locator('.pop');
    await expect(pop.locator('.rref')).toContainText('40:3');
    await expect(pop.locator('.vt')).not.toHaveText('…'); // Isaiah 40:3 loaded
    await expect(pop.locator('.vt')).not.toHaveText('—');
    await pop.locator('.rref').click();
    await expect(pop).toHaveCount(0);
    await expect.poll(() => currentKey(page)).toBe('40:3');
  });

  test('the popover can open the study page, and a tap outside closes it', async ({ page }) => {
    const errors = pageErrors(page);
    await openWith(page, { settings: { lang: 'en' }, place: { book: 'JHN', ch: 1, v: 23 } });
    const c = card(page, '1:23');
    await c.locator('.marker.x').click();
    await page.mouse.click(10, 10);
    await expect(page.locator('.pop')).toHaveCount(0);
    await c.locator('.marker.fn').click();
    await page.locator('.pop .study').click();
    await expectNoErrors(errors);
    await expect(page.locator('.pop')).toHaveCount(0);
    await expect(page.locator('.page')).toBeVisible();
    await expect(page.locator('.page')).toContainText('Footnotes');
  });
});
