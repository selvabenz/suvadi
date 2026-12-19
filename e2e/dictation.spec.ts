import { expect, test, type Page } from '@playwright/test';
import { card, openWith } from './helpers';

// Dictation, with the browser's speech recognition replaced by a fake that
// "hears" whatever the test says.

interface FakeWindow {
  say: (alternatives: string[], interim?: string) => void;
  recLang: string;
}

async function fakeSpeech(page: Page, opts: { hear?: boolean } = {}): Promise<void> {
  await page.addInitScript((hear) => {
    const w = window as unknown as FakeWindow & Record<string, unknown>;
    let rec: Rec | null = null;
    class Rec {
      lang = '';
      onresult: null | ((e: unknown) => void) = null;
      onerror = null;
      onend: null | (() => void) = null;
      start() {
        rec = this;
        w.recLang = this.lang;
      }
      abort() {
        this.onend?.();
      }
    }
    /** The reader says something: an interim result (optional), then the final guesses. */
    w.say = (alternatives, interim) => {
      const r = rec!;
      if (interim) r.onresult?.({ results: [Object.assign([{ transcript: interim }], { isFinal: false })] });
      r.onresult?.({ results: [Object.assign(alternatives.map((transcript) => ({ transcript })), { isFinal: true })] });
      r.onend?.();
    };
    Object.defineProperty(window, 'webkitSpeechRecognition', { value: hear ? Rec : undefined, configurable: true });
    Object.defineProperty(window, 'SpeechRecognition', { value: undefined, configurable: true });
  }, opts.hear ?? true);
}

const say = (page: Page, alternatives: string[], interim?: string) =>
  page.evaluate(([a, i]) => (window as unknown as FakeWindow).say(a as string[], i as string | undefined), [alternatives, interim] as const);
const AI = 'https://ai.example.test/ask';

test.describe('dictation', () => {
  test('a spoken question is asked about the verse', async ({ page }) => {
    const asked: string[] = [];
    await fakeSpeech(page);
    await page.route(AI, async (route) => {
      asked.push(route.request().postDataJSON().message);
      await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ reply: 'An answer.' }) });
    });
    await openWith(page, { settings: { lang: 'en', translation: 'en-ult', aiEndpoint: AI }, place: { book: 'TIT', ch: 1, v: 1 } });
    const c = card(page, '1:1');
    await c.locator('.actions .mic').click();
    await expect(c.locator('.actions .mic')).toHaveAttribute('aria-pressed', 'true');
    await expect(c.locator('.actions .hint')).toHaveText('Speak your question');
    expect(await page.evaluate(() => (window as unknown as FakeWindow).recLang)).toMatch(/^en-/);
    await say(page, ['Who is Titus?', 'who is tight us'], 'who is');

    const explain = page.locator('.page .explain');
    await expect(explain.locator('.asked')).toContainText('Who is Titus?');
    await expect(explain.locator('.reply')).toHaveText('An answer.');
    expect(asked[0]).toContain('Who is Titus?');
    expect(asked[0]).not.toContain('[ONE LINE]');

    // Dig deeper starts from the question and its answer; the microphone fills the box
    await explain.locator('.deeper').click();
    const chat = page.locator('.chat[role=dialog]');
    await expect(chat.locator('.msg.me')).toHaveText('Who is Titus?');
    await chat.locator('.bar .mic').click();
    await say(page, ['And who is Paul?']);
    await expect(chat.locator('input')).toHaveValue('And who is Paul?');
    await expect(chat.locator('.bar .mic')).toHaveAttribute('aria-pressed', 'false');
  });

  test('saying a word marks it in the verse', async ({ page }) => {
    await fakeSpeech(page);
    await openWith(page, { settings: { lang: 'en', translation: 'en-ult' }, place: { book: 'TIT', ch: 1, v: 1 } });
    const c = card(page, '1:1');
    await c.locator('.actions .word').click();
    await c.locator('.actions .mic').click();
    await say(page, ['elephant']);
    await expect(page.locator('.toast')).toContainText('Could not find “elephant”');
    await expect(c.locator('.w.sel')).toHaveCount(0);
    await c.locator('.actions .mic').click();
    await say(page, ['Faith']);
    await expect(c.locator('.w.sel')).toHaveText(/^faith/);
    await expect(c.locator('.actions .go')).toBeEnabled();
  });

  test('no microphones where the browser cannot listen', async ({ page }) => {
    await fakeSpeech(page, { hear: false });
    await openWith(page, { settings: { lang: 'en' }, place: { book: 'JHN', ch: 1, v: 1 } });
    const c = card(page, '1:1');
    await expect(c.locator('.actions .verse')).toBeVisible();
    await expect(page.locator('.mic')).toHaveCount(0);
  });
});
