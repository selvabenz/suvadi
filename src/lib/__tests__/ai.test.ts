import { afterEach, describe, expect, it, vi } from 'vitest';
import { ask, AiError, explainPrompt, inLanguage, languageName, parseExplain, type AiRequest } from '../ai';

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
