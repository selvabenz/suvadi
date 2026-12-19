// AI explanations. A question is sent only when the reader asks one, to the AI
// service URL set in Settings or else the site's default: a small proxy in
// front of unfoldingWord's BT Servant that holds its own secret (worker/, or
// bt-servant-proxy.ts in development). A key typed in Settings is stored on
// this device only and sent as a Bearer token to that endpoint; the proxy
// then asks BT Servant with the reader's key instead of its own.
//
// Request:  POST <endpoint>  { message, reader, verse: { ref, text, translation }, context }
//           (reader: a random id for this device, so the service can keep each
//            reader's conversation apart; it identifies nothing else)
// Response: { reply: string }  (or { text: string })

export interface AiRequest {
  message: string;
  reader?: string;
  verse: { ref: string; text: string; translation: string };
  context: { selection?: string; notes?: string[]; words?: string[] };
}

/** English name of a language code ("ta" -> "Tamil"), for telling the AI service which language to answer in. */
export function languageName(code: string): string {
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'language' }).of(code);
    return name && name !== code ? name : '';
  } catch {
    return '';
  }
}

/** The question, with a request to answer in the language of the Bible the reader has open. */
export function inLanguage(message: string, code: string): string {
  const name = languageName(code);
  return name ? `${message}\n\n(Please answer in ${name}.)` : message;
}

/** The three parts of an explanation, as the explain panel shows them. */
export interface ExplainParts {
  one: string;
  context: string;
  words: string;
}

/**
 * The question Explain asks by itself: three short parts, each under a marker
 * that parseExplain finds again. The markers stay in English whatever language
 * the answer is in.
 *
 * The word explanation follows the reader's Bible: its words in its order, each
 * line beginning with the word as the verse has it, then the Greek, Hebrew or
 * Aramaic behind it. With originalFirst (a setting) it is the other way round.
 */
export function explainPrompt(hasSelection: boolean, originalFirst = false): string {
  const which = hasSelection ? 'The words I am asking about' : 'The one to three most important words in the verse';
  const words = originalFirst
    ? `${which}, in the order they come in the Greek, Hebrew or Aramaic text. Put each word on a line of its own and begin the line with the Greek, Hebrew or Aramaic word; after it give how it is read, the word that stands for it in my verse, and what it means here.`
    : `${which}, in the order they come in the verse as I am reading it: find where each word stands in my verse and list them from the beginning of my verse to its end, not in the order of the Greek, Hebrew or Aramaic. Put each word on a line of its own and begin the line with the word exactly as it stands in my verse; after it give the Greek, Hebrew or Aramaic word behind it, how that is read, and what it means here. Never begin a line with the Greek, Hebrew or Aramaic word.`;
  const what = hasSelection ? 'the words I am asking about, as they are used in this verse,' : 'this verse';
  return [
    `Explain ${what} for an ordinary reader, in three short parts.`,
    'Begin each part with its marker on a line of its own. Write the markers exactly as they are here, in English, and never translate them:',
    '[ONE LINE]',
    `One sentence that says what ${hasSelection ? 'these words mean' : 'the verse means'}.`,
    '[CONTEXT]',
    `Two or three sentences on how ${hasSelection ? 'these words fit' : 'the verse fits'} the passage around ${hasSelection ? 'them' : 'it'}.`,
    '[WORDS]',
    words,
    'No introduction, no closing remarks, and nothing outside the three parts.',
  ].join('\n');
}

/** Split a reply written to explainPrompt into its parts; null when it does not follow the format. */
export function parseExplain(reply: string): ExplainParts | null {
  const re = /\[\s*(ONE[ _-]?LINE|CONTEXT|WORDS?)\s*\]\s*:?/gi;
  const marks = [...reply.matchAll(re)];
  const out: ExplainParts = { one: '', context: '', words: '' };
  marks.forEach((m, i) => {
    const name = m[1].toUpperCase();
    const key = name.startsWith('ONE') ? 'one' : name === 'CONTEXT' ? 'context' : 'words';
    const text = reply.slice(m.index + m[0].length, i + 1 < marks.length ? marks[i + 1].index : undefined).trim();
    if (text && !out[key]) out[key] = text;
  });
  return out.one && (out.context || out.words) ? out : null;
}

const letters = (s: string) => s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

/** Where a line's leading word stands in the verse, or -1. Tries the whole lead, then its first word, then that word a little shorter (an ending may differ). */
function placeInVerse(line: string, verse: string): number {
  const lead = letters(line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').split(/\s[—–-]\s|[—–:(]/)[0]);
  if (!lead) return -1;
  const first = lead.split(' ')[0];
  const tries = [lead, first];
  for (let cut = 1; cut <= 3 && first.length - cut >= 4; cut++) tries.push(first.slice(0, -cut));
  for (const x of tries) {
    const at = verse.indexOf(x);
    if (at >= 0) return at;
  }
  return -1;
}

/**
 * The word explanation with its lines in the order of the reader's verse. Each
 * line begins with a word of the verse (explainPrompt asks for that), so the
 * lines are sorted by where that word stands. The service is asked for this
 * order too, but does not always keep it. Left as it is when any line does not
 * begin with a word of the verse.
 */
export function inVerseOrder(words: string, verseText: string): string {
  const lines = words.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return words;
  const verse = letters(verseText);
  const at = lines.map((l) => placeInVerse(l, verse));
  if (at.some((n) => n < 0)) return words;
  return lines
    .map((line, i) => ({ line, i }))
    .sort((a, b) => at[a.i] - at[b.i] || a.i - b.i)
    .map((x) => x.line)
    .join(/\n\s*\n/.test(words) ? '\n\n' : '\n');
}

export class AiError extends Error {
  /** 'auth': the service refused the key the reader typed in Settings. */
  constructor(public kind: 'noendpoint' | 'network' | 'http' | 'auth' | 'bad', msg: string) {
    super(msg);
  }
}

const READER_KEY = 'suvadi:ai-reader';

/** A random id for this device, made the first time the reader asks. */
export function readerId(): string {
  try {
    let id = localStorage.getItem(READER_KEY);
    if (!id || !/^[a-z0-9-]{8,64}$/i.test(id)) {
      id = crypto.randomUUID();
      localStorage.setItem(READER_KEY, id);
    }
    return id;
  } catch {
    return '';
  }
}

export async function ask(endpoint: string, key: string, req: AiRequest, timeoutMs = 30000): Promise<string> {
  const url = endpoint.trim();
  if (!url) throw new AiError('noendpoint', 'no AI endpoint set');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(key.trim() ? { Authorization: `Bearer ${key.trim()}` } : {}) },
      body: JSON.stringify({ ...req, reader: req.reader || readerId() || undefined }),
      signal: ctl.signal,
    });
  } catch {
    throw new AiError('network', 'AI endpoint unreachable');
  } finally {
    clearTimeout(timer);
  }
  if ((res.status === 401 || res.status === 403) && key.trim()) throw new AiError('auth', `AI endpoint refused the key (HTTP ${res.status})`);
  if (!res.ok) throw new AiError('http', `AI endpoint HTTP ${res.status}`);
  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new AiError('bad', 'AI reply is not JSON');
  }
  const d = data as { reply?: unknown; text?: unknown };
  const reply = typeof d?.reply === 'string' ? d.reply : typeof d?.text === 'string' ? d.text : '';
  if (!reply.trim()) throw new AiError('bad', 'AI reply has no text');
  return reply;
}
