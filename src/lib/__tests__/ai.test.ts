import { afterEach, describe, expect, it, vi } from 'vitest';
import { ask, AiError, explainPrompt, inLanguage, inVerseOrder, languageName, parseExplain, type AiRequest } from '../ai';

const req: AiRequest = { message: 'What is grace?', verse: { ref: 'John 1:14', text: '…', translation: 'ULT' }, context: {} };

afterEach(() => vi.unstubAllGlobals());

describe('inLanguage', () => {
  it('names the language of the open Bible', () => {
    expect(languageName('ta')).toBe('Tamil');
    expect(languageName('hi')).toBe('Hindi');
    expect(languageName('ml')).toBe('Malayalam');
    expect(languageName('pa')).toBe('Punjabi');
    expect(inLanguage('Explain this verse simply.', 'ta')).toBe('Explain this verse simply.\n\n(Please answer in Tamil.)');
  });

  it('leaves the question alone when the language is unknown', () => {
    expect(inLanguage('Why?', '')).toBe('Why?');
  });
});

describe('parseExplain', () => {
  it('splits a reply into its three parts', () => {
    const reply = '[ONE LINE]\nGod loves.\n\n[CONTEXT]\nJesus speaks with Nicodemus.\nAt night.\n[WORDS]\nagapao: to love';
    expect(parseExplain(reply)).toEqual({ one: 'God loves.', context: 'Jesus speaks with Nicodemus.\nAt night.', words: 'agapao: to love' });
  });

  it('accepts markers with text on the same line, a colon, or other letter case', () => {
    expect(parseExplain('[One line]: A.\n[Context] B.\n[Word] C.')).toEqual({ one: 'A.', context: 'B.', words: 'C.' });
  });

  it('gives null for a reply that does not follow the format', () => {
    expect(parseExplain('Just a plain answer.')).toBeNull();
    expect(parseExplain('[ONE LINE]\nOnly this.')).toBeNull();
  });

  it('asks for the markers it reads', () => {
    for (const sel of [true, false]) {
      const p = explainPrompt(sel);
      expect(p).toContain('[ONE LINE]');
      expect(p).toContain('[CONTEXT]');
      expect(p).toContain('[WORDS]');
      expect(explainPrompt(sel, true)).toContain('[WORDS]');
    }
  });

  it("asks for the reader's word first, in the order of the reader's verse", () => {
    for (const sel of [true, false]) {
      const p = explainPrompt(sel);
      expect(p).toContain('in the order they come in the verse as I am reading it: find where each word stands in my verse and list them from the beginning of my verse to its end');
      expect(p).toContain('begin the line with the word exactly as it stands in my verse');
      expect(p).toContain('Never begin a line with the Greek, Hebrew or Aramaic word.');
    }
    expect(explainPrompt(true)).toContain('The words I am asking about, in the order');
    expect(explainPrompt(false)).toContain('The one to three most important words in the verse, in the order');
  });

  it("puts the word explanation in the order of the reader's verse", () => {
    const verse = 'தேவன், தம்முடைய ஒரேபேறான மகனை விசுவாசிக்கிறவன் எவனோ அவன் கெட்டுப் போகாமல் அழியா வாழ்வைப் பெறும்படிக்கு, அவரைக் கொடுத்து, இவ்வளவாய் உலகத்தில் அன்பு செலுத்தினார்.';
    const a = 'அன்பு செலுத்தினார் — கிரேக்கம்: ἠγάπησεν; அன்பு.';
    const b = 'ஒரேபேறான மகன் — கிரேக்கம்: μονογενῆ; ஒரே மகன்.';   // the verse has "மகனை"
    const c = 'அழியா வாழ்வு — கிரேக்கம்: ζωὴν αἰώνιον; நித்திய வாழ்வு.';
    expect(inVerseOrder([a, b, c].join('\n\n'), verse)).toBe([b, c, a].join('\n\n'));
    // list marks and bold do not hide the word
    expect(inVerseOrder('- **created**: bara\n- **In the beginning**: bereshit', 'In the beginning God created the heavens')).toBe('- **In the beginning**: bereshit\n- **created**: bara');
    // already in order, a single line, or a line that does not begin with a word of the verse: unchanged
    expect(inVerseOrder('God: elohim\ncreated: bara', 'In the beginning God created')).toBe('God: elohim\ncreated: bara');
    expect(inVerseOrder('created: bara', 'In the beginning God created')).toBe('created: bara');
    const odd = 'created: bara\nNote that this is prose.\nGod: elohim';
    expect(inVerseOrder(odd, 'In the beginning God created')).toBe(odd);
  });

  it('asks for the original word first when the reader chose that', () => {
    for (const sel of [true, false]) {
      const p = explainPrompt(sel, true);
      expect(p).toContain('in the order they come in the Greek, Hebrew or Aramaic text');
      expect(p).toContain('begin the line with the Greek, Hebrew or Aramaic word;');
      expect(p).not.toContain('Never begin a line');
    }
  });
});

describe('ask', () => {
  it('refuses without an endpoint', async () => {
    await expect(ask('', '', req)).rejects.toMatchObject({ kind: 'noendpoint' });
  });

  it('posts JSON with the key and returns the reply', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ reply: 'Grace is a gift.' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(ask('https://example.test/ask', 'k1', req)).resolves.toBe('Grace is a gift.');
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer k1');
    expect(JSON.parse(init.body as string).message).toBe('What is grace?');
  });

  it("says so when the reader's own key is refused", async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })));
    await expect(ask('https://example.test', 'bts_wrong', req)).rejects.toMatchObject({ kind: 'auth' });
    await expect(ask('https://example.test', '', req)).rejects.toMatchObject({ kind: 'http' });
  });

  it('reports HTTP errors and bad replies', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('x', { status: 500 })));
    await expect(ask('https://example.test', '', req)).rejects.toBeInstanceOf(AiError);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('not json', { status: 200 })));
    await expect(ask('https://example.test', '', req)).rejects.toMatchObject({ kind: 'bad' });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    await expect(ask('https://example.test', '', req)).rejects.toMatchObject({ kind: 'network' });
  });
});
