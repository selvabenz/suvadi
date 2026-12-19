import { expect, test, type Page } from '@playwright/test';
import { card, openWith } from './helpers';

// Notes and key terms come in the language of the open Bible where a
// translation exists (public/data/helps/), and in English where it does not.

const DEVANAGARI = /[\u0900-\u097F]/;
const TAMIL = /[\u0B80-\u0BFF]/;

async function helps(page: Page, translation: string, book: string, key = '1:1') {
  await openWith(page, { settings: { lang: 'en', translation }, place: { book, ch: 1, v: 1 } });
  const c = card(page, key);
  await c.locator('.rail button[aria-expanded]').click();
  await c.locator('.menu button').first().click();
  const study = page.locator('.page[role=dialog]');
  await study.locator('[role=tab]', { hasText: 'Helps' }).click();
  await expect(study.locator('.note').first()).toBeVisible();
  return study;
}

test.describe('helps in the language of the Bible', () => {
  test('Hindi: notes, key terms and their articles are in Hindi', async ({ page }) => {
    const study = await helps(page, 'hi-irv', 'TIT');
    await expect(study.locator('.note').first()).toContainText(DEVANAGARI);
    await expect(study.locator('.term').first()).toHaveText(DEVANAGARI);
    await study.locator('.term').first().click();
    await expect(study.locator('.art h3')).toHaveText(DEVANAGARI);
    await expect(study.locator('.art')).toContainText(DEVANAGARI);
  });

  test('Hindi: a book with no Hindi notes keeps its English notes', async ({ page }) => {
    const study = await helps(page, 'hi-irv', 'PSA');
    // The note is English; only the label of its linked Academy article is Hindi.
    await expect(study.locator('.note').first()).toContainText(/The psalmist is using/);
  });

  test('Tamil: key terms are in Tamil, notes stay in English', async ({ page }) => {
    const study = await helps(page, 'ta-irv', 'TIT');
    await expect(study.locator('.term').first()).toHaveText(TAMIL);
    await expect(study.locator('.note').first()).toContainText(/[a-z]{4}/);
    await study.locator('.term').first().click();
    await expect(study.locator('.art h3')).toHaveText(TAMIL);
  });

  test('English ULT: everything stays in English', async ({ page }) => {
    const study = await helps(page, 'en-ult', 'TIT');
    await expect(study.locator('.term').first()).toHaveText(/^[A-Za-z ,'-]+$/);
    await expect(study.locator('.note').first()).not.toContainText(DEVANAGARI);
  });
});
