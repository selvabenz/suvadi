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

  test('Tamil: key terms and New Testament notes are in Tamil; passage notes say which verses', async ({ page }) => {
    const study = await helps(page, 'ta-irv', 'TIT');
    await expect(study.locator('.term').first()).toHaveText(TAMIL);
    await expect(study.locator('.note').first()).toContainText(TAMIL);
    await expect(study.locator('.note .range').first()).toHaveText(/Verses 1–3/);
    await study.locator('.term').first().click();
    await expect(study.locator('.art h3')).toHaveText(TAMIL);
  });

  test('Tamil: an Old Testament book has no Tamil notes and keeps the English ones', async ({ page }) => {
    const study = await helps(page, 'ta-irv', 'PSA');
    await expect(study.locator('.note').first()).toContainText(/The psalmist is using/);
  });

  test('Malayalam: notes are in Malayalam', async ({ page }) => {
    const study = await helps(page, 'ml-irv', 'TIT');
    await expect(study.locator('.note').first()).toContainText(/[\u0D00-\u0D7F]/);
  });

  test('the switch turns the helps to English and back, and is remembered', async ({ page }) => {
    const study = await helps(page, 'hi-irv', 'TIT');
    const sw = study.locator('.langs');
    await expect(sw.locator('button')).toHaveText(['हिन्दी', 'English']);
    await expect(sw.locator('button').first()).toHaveAttribute('aria-checked', 'true');
    await sw.locator('button', { hasText: 'English' }).click();
    await expect(study.locator('.note').first()).not.toContainText(DEVANAGARI);
    await expect(study.locator('.note').first()).toContainText(/[a-z]{4}/);
    await expect(study.locator('.term').first()).toHaveText(/^[A-Za-z ,'-]+$/);
    await study.locator('.term').first().click();
    await expect(study.locator('.art h3')).toHaveText(/^[A-Za-z ,'()-]+$/);
    // remembered after a reload
    await page.reload();
    const c = card(page, '1:1');
    await c.locator('.rail button[aria-expanded]').click();
    await c.locator('.menu button').first().click();
    const again = page.locator('.page[role=dialog]');
    await again.locator('[role=tab]', { hasText: 'Helps' }).click();
    await expect(again.locator('.langs button', { hasText: 'English' })).toHaveAttribute('aria-checked', 'true');
    await expect(again.locator('.note').first()).not.toContainText(DEVANAGARI);
    await again.locator('.langs button').first().click();
    await expect(again.locator('.note').first()).toContainText(DEVANAGARI);
    await expect(again.locator('.term').first()).toHaveText(DEVANAGARI);
  });

  test('English ULT: everything stays in English', async ({ page }) => {
    const study = await helps(page, 'en-ult', 'TIT');
    await expect(study.locator('.term').first()).toHaveText(/^[A-Za-z ,'-]+$/);
    await expect(study.locator('.note').first()).not.toContainText(DEVANAGARI);
    await expect(study.locator('.langs')).toHaveCount(0);
  });
});
