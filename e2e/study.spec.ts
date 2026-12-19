import { expect, test } from '@playwright/test';
import { card, expectNoErrors, openWith, pageErrors } from './helpers';

test.describe('study page', () => {
  test('opens from the verse menu with its tabs, and Back closes it', async ({ page }) => {
    const errors = pageErrors(page);
    await openWith(page, { settings: { lang: 'en' }, place: { book: 'TIT', ch: 1, v: 1 } });
    const c = card(page, '1:1');
    await c.locator('.rail button[aria-expanded]').click();
    await c.locator('.menu button').first().click();
    const study = page.locator('.page[role=dialog]');
    await expect(study).toBeVisible();
    await expect(page.locator('nav.bottom')).toHaveCount(0);
    await expect(study.locator('[role=tab]')).toHaveText([/My note/, /Footnotes/, /Cross refs/, /Words/, /Helps/]);
    await study.locator('[role=tab]', { hasText: 'Helps' }).click();
    await expect(study.locator('.note').first()).toBeVisible();
    await study.locator('[role=tab]', { hasText: 'Words' }).click();
    await expect(study.locator('.wl li').first()).toBeVisible();
    await study.locator('.back').click();
    await expect(study).toHaveCount(0);
    await expect(page.locator('nav.bottom')).toBeVisible();
    await expectNoErrors(errors);
  });

  test('my note is saved and goes to WhatsApp with the verse', async ({ page }) => {
    await openWith(page, { settings: { lang: 'en' }, place: { book: 'JHN', ch: 1, v: 1 } });
    await page.evaluate(() => {
      (window as unknown as { opened: string[] }).opened = [];
      window.open = ((u: string) => {
        (window as unknown as { opened: string[] }).opened.push(u);
        return null;
      }) as typeof window.open;
    });
    const c = card(page, '1:1');
    await c.locator('.rail button[aria-expanded]').click();
    await c.locator('.menu button').nth(2).click();
    await page.locator('.page textarea').fill('Grace upon grace');
    await page.locator('.share .wa').click();
    const url = decodeURIComponent((await page.evaluate(() => (window as unknown as { opened: string[] }).opened[0])) ?? '');
    expect(url).toContain('wa.me');
    expect(url).toContain('1:1');
    expect(url).toContain('Grace upon grace');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('suvadi:v1')!).notes['JHN.1.1'].text)).toBe('Grace upon grace');
  });

  test('explain: circle words and see the original words (ULT)', async ({ page }) => {
    await page.route('https://ai.example.test/ask', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ reply: 'ok' }) }),
    );
    await openWith(page, { settings: { lang: 'en', translation: 'en-ult', aiEndpoint: 'https://ai.example.test/ask' }, place: { book: 'TIT', ch: 1, v: 1 } });
    const c = card(page, '1:1');
    await c.locator('.actions .word').click();
    await expect(c.locator('.actions .go')).toBeDisabled(); // nothing picked yet
    await c.locator('.w', { hasText: /^faith/ }).click();
    await c.locator('.actions .go').click();
    const explain = page.locator('.page .explain');
    await expect(explain).toContainText('faith');
    await expect(page.locator('.page .orig li').first()).toContainText('πίστιν');
    await expect(page.locator('.page .note.hit').first()).toBeVisible();
  });

  test('Escape goes back from a Words article, then closes the page', async ({ page }) => {
    await openWith(page, { settings: { lang: 'en' }, place: { book: 'TIT', ch: 1, v: 1 } });
    const c = card(page, '1:1');
    await c.locator('.rail button[aria-expanded]').click();
    await c.locator('.menu button').first().click();
    const study = page.locator('.page[role=dialog]');
    await study.locator('[role=tab]', { hasText: 'Helps' }).click();
    await study.locator('.term').first().click();
    await expect(study.locator('.art h3')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(study.locator('.art')).toHaveCount(0);
    await expect(study).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(study).toHaveCount(0);
  });

  test('Explain answers at once, and Dig deeper continues in a separate chat', async ({ page }) => {
    const asked: { message: string; selection?: string }[] = [];
    await page.route('https://ai.example.test/ask', async (route) => {
      const body = route.request().postDataJSON();
      asked.push({ message: body.message, selection: body.context.selection });
      const reply = asked.length === 1
        ? `notes:${body.context.notes.length} words:${body.context.words.length} ref:${body.verse.ref}`
        : `follow-up:${body.message}`;
      await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ reply }) });
    });
    await openWith(page, { settings: { lang: 'en', translation: 'en-ult', aiEndpoint: 'https://ai.example.test/ask' }, place: { book: 'TIT', ch: 1, v: 1 } });
    const c = card(page, '1:1');
    await c.locator('.actions .verse').click();

    // no typing: the explanation arrives by itself
    const reply = page.locator('.page .explain .reply');
    await expect(reply).toContainText('ref:Titus 1:1');
    const [, notes, words] = /notes:(\d+) words:(\d+)/.exec(await reply.innerText())!;
    expect(Number(notes)).toBeGreaterThan(0);
    expect(Number(words)).toBeGreaterThan(0);
    expect(asked[0].message).toContain('[ONE LINE]');
    expect(asked[0].message).toContain('(Please answer in English.)'); // the ULT is English

    await page.locator('.page .explain .deeper').click();
    const chat = page.locator('.chat[role=dialog]');
    await expect(chat.locator('.msg').first()).toContainText('ref:Titus 1:1');
    await chat.locator('input').fill('What is faith here?');
    await chat.locator('button[type=submit]').click();
    await expect(chat.locator('.msg.me')).toHaveText('What is faith here?');
    await expect(chat.locator('.msg').last()).toContainText('follow-up:What is faith here?');

    // Escape leaves the chat first, then the study page
    await page.keyboard.press('Escape');
    await expect(chat).toHaveCount(0);
    await expect(reply).toBeVisible();
  });

  test('an explanation in three parts shows as three cards', async ({ page }) => {
    let asked = '';
    await page.route('https://ai.example.test/ask', (route) => {
      asked = route.request().postDataJSON().message;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ reply: '[ONE LINE]\nPaul serves God.\n\n[CONTEXT]\nThe letter opens here.\n\n[WORDS]\nGod: theos (Greek), God\nservant: doulos (Greek), a slave' }),
      });
    });
    await openWith(page, { settings: { lang: 'en', translation: 'en-ult', aiEndpoint: 'https://ai.example.test/ask' }, place: { book: 'TIT', ch: 1, v: 1 } });
    await card(page, '1:1').locator('.actions .verse').click();
    const explain = page.locator('.page .explain');
    await expect(explain.locator('.sec.one')).toContainText('In one line');
    await expect(explain.locator('.sec.one p')).toHaveText('Paul serves God.');
    await expect(explain.locator('.sec.ctx p')).toHaveText('The letter opens here.');
    // the lines follow the order of the verse ("a servant of God"), whatever order they came in
    await expect(explain.locator('.sec.wrd p')).toHaveText(/^servant: doulos \(Greek\), a slave\s+God: theos \(Greek\), God$/);
    // the reader's word first, unless Settings says otherwise
    expect(asked).toContain('begin the line with the word exactly as it stands in my verse');
    await expect(explain.locator('.reply')).toHaveCount(0);
    await explain.locator('.deeper').click();
    await expect(page.locator('.chat .msg').first()).toContainText('Context in the passage');
  });

  test('the Settings switch asks for the original word first', async ({ page }) => {
    let asked = '';
    await page.route('https://ai.example.test/ask', (route) => {
      asked = route.request().postDataJSON().message;
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ reply: 'explained' }) });
    });
    await openWith(page, { settings: { lang: 'en', translation: 'en-ult', aiEndpoint: 'https://ai.example.test/ask' }, place: { book: 'TIT', ch: 1, v: 1 } });
    await page.locator('nav.bottom button[aria-label="Settings"]').click();
    const row = page.locator('.sw-row', { hasText: 'Original word first in Word explanation' });
    await expect(row.getByRole('switch')).not.toBeChecked();
    await row.click();
    await expect(row.getByRole('switch')).toBeChecked();
    await page.locator('nav.bottom button[aria-label="Read"]').click();
    await card(page, '1:1').locator('.actions .verse').click();
    await expect(page.locator('.page .explain .reply')).toHaveText('explained');
    expect(asked).toContain('begin the line with the Greek, Hebrew or Aramaic word;');
  });

  test('Explain on circled words asks about those words', async ({ page }) => {
    let selection = '';
    await page.route('https://ai.example.test/ask', async (route) => {
      selection = route.request().postDataJSON().context.selection ?? '';
      await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ reply: 'explained' }) });
    });
    await openWith(page, { settings: { lang: 'en', translation: 'en-ult', aiEndpoint: 'https://ai.example.test/ask' }, place: { book: 'TIT', ch: 1, v: 1 } });
    const c = card(page, '1:1');
    await c.locator('.actions .word').click();
    await expect(c.locator('.actions .go')).toBeDisabled(); // nothing picked yet
    await c.locator('.w', { hasText: /^faith/ }).click();
    await c.locator('.actions .go').click();
    await expect(page.locator('.page .explain .reply')).toHaveText('explained');
    expect(selection).toContain('faith');
  });
});
