import { test, expect, type Locator, type Page } from '@playwright/test';
import { card, openWith } from './helpers';

// Circle to explain: press and hold on the verse, then draw round a word, a
// phrase or the whole verse. The buttons under the verse stay as they are.

const AI = 'https://ai.example.test/ask';

async function open(page: Page) {
  await page.route(AI, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ reply: 'ok' }) }),
  );
  await openWith(page, { settings: { lang: 'en', translation: 'en-ult', aiEndpoint: AI }, place: { book: 'JHN', ch: 3, v: 16 } });
  const c = card(page, '3:16');
  await c.locator('.actions .verse').waitFor();
  await page.evaluate(() => document.fonts.ready);
  return c;
}

/** The on-screen box of the first occurrence of a word in the verse text. */
async function wordBox(c: Locator, word: string) {
  return c.locator('.text').evaluate((el, w) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const i = (n as Text).data.indexOf(w);
      if (i < 0) continue;
      const r = document.createRange();
      r.setStart(n, i);
      r.setEnd(n, i + w.length);
      const b = r.getBoundingClientRect();
      return { x: b.left, y: b.top, w: b.width, h: b.height };
    }
    throw new Error('word not found: ' + w);
  }, word);
}

/** Press and hold at the box's top-left corner, then draw a loop round the box. */
async function circle(page: Page, b: { x: number; y: number; w: number; h: number }, opts: { hold?: number; lift?: boolean } = {}) {
  const pad = 7;
  const x0 = b.x - pad, y0 = b.y - pad, x1 = b.x + b.w + pad, y1 = b.y + b.h + pad;
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  await page.waitForTimeout(opts.hold ?? 420);
  for (const [x, y] of [[x1, y0], [x1, y1], [x0, y1], [x0, y0 + 2]]) await page.mouse.move(x, y, { steps: 6 });
  if (opts.lift !== false) await page.mouse.up();
}

test.describe('circle to explain', () => {
  test('a loop round one word explains that word', async ({ page }) => {
    const c = await open(page);
    await expect(c.locator('.actions .hint')).toHaveText('Press and hold, then circle a word or the verse.');
    await circle(page, await wordBox(c, 'loved'));
    await expect(c.locator('.pickchip')).toContainText('Explaining “loved”');
    await expect(page.locator('.page .explain mark')).toHaveText('loved');
    await expect(page.locator('.page .ptitle')).toContainText('Explain word');
  });

  test('a loop round neighbouring words explains the phrase', async ({ page }) => {
    const c = await open(page);
    const a = await wordBox(c, 'God');
    const z = await wordBox(c, 'loved');
    expect(a.y).toBe(z.y); // one line
    await circle(page, { x: a.x, y: a.y, w: z.x + z.w - a.x, h: a.h });
    await expect(page.locator('.page .explain mark')).toHaveText('God so loved');
  });

  test('the ink, the fingertip, the word tint and the pill show while drawing', async ({ page }) => {
    const c = await open(page);
    await circle(page, await wordBox(c, 'loved'), { lift: false });
    await expect(c.locator('.ink .main')).toHaveAttribute('d', /^M-?[\d.]+ -?[\d.]+Q/);
    await expect(c.locator('.ink .tip')).toBeVisible();
    await expect(c.locator('.marks .mk')).toHaveCount(1);
    await expect(c.locator('.drawpill')).toHaveText('Drawing · lift to explain');
    await page.mouse.up();
  });

  test('a loop round most of the verse explains the verse', async ({ page }) => {
    const c = await open(page);
    const b = (await c.locator('.text').boundingBox())!;
    await circle(page, { x: b.x, y: b.y, w: b.width, h: b.height }, { lift: false });
    await expect(c.locator('.drawpill')).toHaveText('Whole verse · lift to explain');
    await page.mouse.up();
    await expect(c.locator('.pickchip')).toContainText('Explaining this verse');
    await expect(page.locator('.page .ptitle')).toContainText('Explain verse');
    await expect(page.locator('.page .explain mark')).toHaveCount(0);
  });

  test('a loop round empty space does nothing', async ({ page }) => {
    const c = await open(page);
    const b = (await c.locator('.text').boundingBox())!;
    await circle(page, { x: b.x + 40, y: b.y - 120, w: 60, h: 30 });
    await expect(c.locator('.ink')).toHaveCount(0);
    await expect(c.locator('.pickchip')).toHaveCount(0);
    await page.waitForTimeout(1200);
    await expect(page.locator('.page[role=dialog]')).toHaveCount(0);
  });

  test('Undo on the chip cancels', async ({ page }) => {
    const c = await open(page);
    await circle(page, await wordBox(c, 'loved'));
    await c.locator('.pickchip .undo').click();
    await expect(c.locator('.pickchip')).toHaveCount(0);
    await expect(c.locator('.marks')).toHaveCount(0);
    await page.waitForTimeout(1200);
    await expect(page.locator('.page[role=dialog]')).toHaveCount(0);
    await expect(c.locator('.actions .verse')).toBeVisible();
  });

  test('a quick drag with no hold draws nothing, and a hold without moving opens the menu', async ({ page }) => {
    const c = await open(page);
    await circle(page, await wordBox(c, 'loved'), { hold: 0 });
    await expect(c.locator('.ink')).toHaveCount(0);
    await expect(c.locator('.pickchip')).toHaveCount(0);

    const b = await wordBox(c, 'loved');
    await page.mouse.move(b.x + 5, b.y + 5);
    await page.mouse.down();
    await page.waitForTimeout(500);
    await page.mouse.up();
    await expect(c.locator('.menu')).toBeVisible();
    await expect(c.locator('.pickchip')).toHaveCount(0);
  });
});
