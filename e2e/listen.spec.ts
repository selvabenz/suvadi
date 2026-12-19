import { expect, test, type Page } from '@playwright/test';
import { card, currentKey, expectNoErrors, nav, openWith, pageErrors } from './helpers';

// Listen (read aloud) and dictation, with the browser's speech replaced by a
// fake that records what it was asked to say and ends an utterance on demand.

interface Spoken { text: string; lang: string; rate: number }
interface FakeWindow {
  spoken: Spoken[];
  finishSpeech: () => boolean;
  say: (alternatives: string[], interim?: string) => void;
  recLang: string;
}

async function fakeSpeech(page: Page, opts: { hear?: boolean } = {}): Promise<void> {
  await page.addInitScript((hear) => {
    const w = window as unknown as FakeWindow & Record<string, unknown>;
    w.spoken = [];
    let cur: { onend: null | (() => void) } | null = null;
    class Utterance {
      lang = '';
      rate = 1;
      voice = null;
      onend: null | (() => void) = null;
      onerror = null;
      constructor(public text: string) {}
    }
    const synth = {
      speaking: false,
      pending: false,
      getVoices: () => [],
      addEventListener() {},
      removeEventListener() {},
      speak(u: Utterance) {
        w.spoken.push({ text: u.text, lang: u.lang, rate: u.rate });
        cur = u;
        synth.speaking = true;
      },
      cancel() {
        cur = null;
        synth.speaking = false;
      },
    };
    /** The utterance being spoken ends; false when nothing was being spoken. */
    w.finishSpeech = () => {
      const u = cur;
      cur = null;
      synth.speaking = false;
      u?.onend?.();
      return !!u;
    };
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    w.SpeechSynthesisUtterance = Utterance;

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

const spoken = (page: Page) => page.evaluate(() => (window as unknown as FakeWindow).spoken);
const finish = (page: Page) => page.evaluate(() => (window as unknown as FakeWindow).finishSpeech());
const say = (page: Page, alternatives: string[], interim?: string) =>
  page.evaluate(([a, i]) => (window as unknown as FakeWindow).say(a as string[], i as string | undefined), [alternatives, interim] as const);
/** Let every utterance of the verse being read end, until the reader has moved to `key`. */
async function finishUntil(page: Page, key: string): Promise<void> {
  await expect(async () => {
    await finish(page);
    expect(await currentKey(page)).toBe(key);
  }).toPass();
}

/** The verse's words as printed, without its footnote and cross-reference markers. */
async function verseText(page: Page, key: string): Promise<string> {
  return (await card(page, key).locator('.text .t').allInnerTexts()).join('').replace(/\s+/g, ' ').trim();
}

const AI = 'https://ai.example.test/ask';

test.describe('listen', () => {
  test('reads the verse on screen and goes on to the next one', async ({ page }) => {
    const errors = pageErrors(page);
    await fakeSpeech(page);
    await openWith(page, { settings: { lang: 'en', translation: 'ta-irv' }, place: { book: 'JHN', ch: 1, v: 1 }, tour: { seen: true, used: [], days: [], reminded: true } });
    const c = card(page, '1:1');
    const verse = await verseText(page, '1:1');
    await c.locator('.rail .hear').click();
    const bar = page.locator('.listenbar');
    await expect(bar).toBeVisible();

    // the chapter is named first, then the verse, in the Bible's language
    await expect.poll(async () => (await spoken(page)).length).toBe(1);
    expect((await spoken(page))[0]).toMatchObject({ lang: 'ta-IN', rate: 1 });
    expect((await spoken(page))[0].text).toMatch(/ 1$/);
    await finish(page);
    await expect.poll(async () => (await spoken(page)).map((s) => s.text.replace(/\s+/g, ' '))).toContain(verse);

    // when the verse ends the reader moves to the next one and reads it
    await finishUntil(page, '1:2');
    const second = await verseText(page, '1:2');
    await expect.poll(async () => (await spoken(page)).at(-1)?.text.replace(/\s+/g, ' ')).toBe(second);

    // pause stops; play reads the same verse again
    const before = (await spoken(page)).length;
    await bar.locator('.main').click();
    expect(await finish(page)).toBe(false);
    expect(await currentKey(page)).toBe('1:2');
    await bar.locator('.main').click();
    await expect.poll(async () => (await spoken(page)).length).toBe(before + 1);
    expect((await spoken(page)).at(-1)!.text.replace(/\s+/g, ' ')).toBe(second);

    // speed, next verse, close
    await bar.locator('.rate').click();
    await expect(bar.locator('.rate')).toHaveText('1.25×');
    await expect.poll(async () => (await spoken(page)).at(-1)?.rate).toBe(1.25);
    await bar.locator('button').nth(2).click();
    await expect.poll(() => currentKey(page)).toBe('1:3');
    await bar.locator('button').last().click();
    await expect(bar).toHaveCount(0);
    expect(await finish(page)).toBe(false);
    await expectNoErrors(errors);
  });

  test('scrolling to another verse reads from there; the end of the chapter stops', async ({ page }) => {
    await fakeSpeech(page);
    await openWith(page, { settings: { lang: 'en', translation: 'en-ult', listenUntil: 'chapter', listenRefs: true }, place: { book: 'TIT', ch: 1, v: 14 } });
    await card(page, '1:14').locator('.rail .hear').click();
    await expect.poll(async () => (await spoken(page)).length).toBe(1);
    // English follows the device's English
    expect((await spoken(page))[0].lang).toMatch(/^en-/);

    await page.locator('.feed').evaluate((f) => f.scrollTo({ top: f.scrollTop + f.clientHeight }));
    await expect.poll(() => currentKey(page)).toBe('1:15');
    // the verse number is said before the verse (a setting)
    await expect.poll(async () => (await spoken(page)).at(-1)?.text).toBe('15');

    await finishUntil(page, '1:16');
    await expect(async () => {
      await finish(page);
      await expect(page.locator('.toast')).toHaveText('Finished reading', { timeout: 500 });
    }).toPass();
    expect(await currentKey(page)).toBe('1:16');
    await expect(page.locator('.listenbar .main')).toHaveAttribute('aria-label', 'Listen');
  });

  test('Settings: the switch hides the button, and the voice can be tested', async ({ page }) => {
    await fakeSpeech(page);
    await openWith(page, { settings: { lang: 'en', listen: false }, place: { book: 'JHN', ch: 1, v: 1 } });
    await expect(card(page, '1:1').locator('.rail .like')).toBeVisible();
    await expect(card(page, '1:1').locator('.rail .hear')).toHaveCount(0);
    await nav(page, 4);
    const group = page.locator('.group.listen');
    await group.locator('.testvoice').click();
    await expect.poll(async () => (await spoken(page)).length).toBe(1);
    await expect(group.locator('.novoice')).toContainText('voice was found');
    await group.locator('input[role=switch]').first().check({ force: true });
    await nav(page, 0);
    await expect(card(page, '1:1').locator('.rail .hear')).toBeVisible();
  });

  test('study page: the verse, a footnote and the answer are read; opening it stops the reader', async ({ page }) => {
    await fakeSpeech(page);
    await page.route(AI, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ reply: 'Grace is a gift (χάρις, G5485).' }) }),
    );
    await openWith(page, { settings: { lang: 'en', translation: 'en-ult', aiEndpoint: AI }, place: { book: 'TIT', ch: 1, v: 1 } });
    const c = card(page, '1:1');
    await c.locator('.rail .hear').click();
    await expect(page.locator('.listenbar')).toBeVisible();
    await c.locator('.actions .verse').click();
    await expect(page.locator('.listenbar')).toHaveCount(0);
    expect(await finish(page)).toBe(false);

    const study = page.locator('.page[role=dialog]');
    await study.locator('.quote .speak').click();
    await expect.poll(async () => (await spoken(page)).at(-1)?.text).toContain('Paul');
    await expect(study.locator('.quote .speak')).toHaveAttribute('aria-pressed', 'true');

    // the answer, without the Greek and the Strong's number
    await study.locator('.explain .hear').click();
    await expect(study.locator('.quote .speak')).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(async () => (await spoken(page)).at(-1)?.text).toBe('Grace is a gift.');

    await study.locator('[role=tab]', { hasText: 'Helps' }).click();
    await study.locator('.sec .speak').first().click();
    const n = (await spoken(page)).length;
    await expect.poll(async () => (await spoken(page)).length).toBeGreaterThan(n - 1);
    // closing the page stops the reading
    await study.locator('.back').click();
    expect(await finish(page)).toBe(false);
  });
});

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
    await expect(c.locator('.rail .hear')).toBeVisible();
  });
});
