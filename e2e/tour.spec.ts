import { expect, test } from '@playwright/test';
import { card, nav, openWith, saved } from './helpers';

test.describe('app tour', () => {
  test('opens on first use, walks through eight stops, and does not come back', async ({ page }) => {
    await page.goto('');
    const tour = page.locator('.tour');
    await expect(tour.locator('h2')).toHaveText('One verse at a time');
    await expect(tour.locator('.count')).toHaveText('1 / 8');
    for (let i = 0; i < 7; i++) await tour.locator('.next').click();
    await expect(tour.locator('h2')).toHaveText('Plan, Saved, Search');
    await expect(tour.locator('.next')).toHaveText('Start reading');
    await tour.locator('.next').click();
    await expect(tour).toHaveCount(0);
    expect((await saved(page)).tour).toMatchObject({ seen: true });
    await page.reload();
    await expect(card(page, '1:1').locator('.text')).toBeVisible();
    await expect(tour).toHaveCount(0);
  });

  test('Skip closes it, and Settings can replay it', async ({ page }) => {
    await page.goto('');
    await page.locator('.tour .skip').click();
    await expect(page.locator('.tour')).toHaveCount(0);
    await nav(page, 4);
    await page.locator('.settings .replay').click();
    await expect(page.locator('.tour h2')).toHaveText('One verse at a time');
  });

  test('someone who already used the app gets no tour', async ({ page }) => {
    await openWith(page, { settings: { lang: 'en' } });
    await expect(card(page, '1:1').locator('.text')).toBeVisible();
    await expect(page.locator('.tour')).toHaveCount(0);
  });

  test('on the third day, unused features are listed once', async ({ page }) => {
    const state = {
      settings: { lang: 'en' },
      tour: { seen: true, used: ['swipe', 'pills', 'double', 'long', 'nav'], days: ['2020-01-01', '2020-01-02'], reminded: false },
    };
    await openWith(page, state);
    const tour = page.locator('.tour');
    await expect(tour.locator('h2')).toHaveText('Have you tried these?');
    await expect(tour.locator('li b')).toHaveText(['Explain', 'Send to WhatsApp']);
    await tour.locator('.next').click(); // Show me
    await expect(tour.locator('h2')).toHaveText('Explain');
    await expect(tour.locator('.count')).toHaveText('1 / 2');
    await tour.locator('.next').click();
    await tour.locator('.next').click();
    await expect(tour).toHaveCount(0);
    expect((await saved(page)).tour).toMatchObject({ reminded: true });
    await page.reload();
    await expect(card(page, '1:1').locator('.text')).toBeVisible();
    await expect(tour).toHaveCount(0);
  });

  test('nothing is listed before the third day, or when everything was used', async ({ page }) => {
    await openWith(page, { settings: { lang: 'en' }, tour: { seen: true, used: [], days: ['2020-01-01'], reminded: false } });
    await expect(card(page, '1:1').locator('.text')).toBeVisible();
    await expect(page.locator('.tour')).toHaveCount(0);
    await openWith(page, {
      settings: { lang: 'en' },
      tour: { seen: true, used: ['swipe', 'pills', 'double', 'long', 'ai', 'two', 'nav'], days: ['2020-01-01', '2020-01-02'], reminded: false },
    });
    await expect(card(page, '1:1').locator('.text')).toBeVisible();
    await expect(page.locator('.tour')).toHaveCount(0);
  });

  test('using a feature is remembered', async ({ page }) => {
    await openWith(page, { settings: { lang: 'en' } });
    await expect(card(page, '1:1').locator('.text')).toBeVisible();
    await nav(page, 1);
    await nav(page, 0);
    await page.locator('.pill.title').click();
    expect(((await saved(page)).tour as { used: string[] }).used).toEqual(['nav', 'pills']);
  });
});
