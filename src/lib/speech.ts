import type { Book, Ref, Verse } from './types';

// Listen (read aloud) uses the device's own voices through the Web Speech API:
// nothing is fetched and no text leaves the device. This file is the part that
// needs no browser: which voice, how a verse is cut into utterances, and which
// verse comes next. speaker.svelte.ts does the speaking.

export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

const TAGS: Record<string, string> = { ta: 'ta-IN', hi: 'hi-IN', ml: 'ml-IN', pa: 'pa-IN' };

/** "ta" -> "ta-IN"; English follows the device's own English, else Indian English. */
export function langTag(lang: string, deviceLang = typeof navigator !== 'undefined' ? navigator.language : ''): string {
  const norm = lang.replace('_', '-');
  if (norm.includes('-')) return norm;
  const base = norm.toLowerCase();
  if (base === 'en') return /^en-/i.test(deviceLang) ? deviceLang : 'en-IN';
  return TAGS[base] ?? norm;
}

/** The language part of a voice's tag (Android writes "ta_IN"). */
function baseOf(tag: string): string {
  return tag.replace('_', '-').split('-')[0].toLowerCase();
}

export interface VoiceLike {
  voiceURI: string;
  name: string;
  lang: string;
  localService?: boolean;
  default?: boolean;
}

/** The device's voices for a language, on-device ones first. */
export function voicesFor<V extends VoiceLike>(voices: V[], lang: string): V[] {
  const base = baseOf(lang);
  const want = langTag(lang).toLowerCase();
  const score = (v: V) => (v.localService ? 0 : 2) + (v.lang.replace('_', '-').toLowerCase() === want ? 0 : 1);
  return voices.filter((v) => baseOf(v.lang) === base).sort((a, b) => score(a) - score(b));
}

/** The reader's chosen voice if the device still has it, else the best one for the language, else none. */
export function pickVoice<V extends VoiceLike>(voices: V[], lang: string, preferredURI?: string): V | null {
  const mine = voicesFor(voices, lang);
  return (preferredURI && mine.find((v) => v.voiceURI === preferredURI)) || mine[0] || null;
}

/** The device's voices; some browsers only have them after `voiceschanged`. */
export function loadVoices(timeout = 1500): Promise<SpeechSynthesisVoice[]> {
  if (!speechSupported()) return Promise.resolve([]);
  const synth = window.speechSynthesis;
  const now = synth.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      synth.removeEventListener?.('voiceschanged', finish);
      resolve(synth.getVoices());
    };
    synth.addEventListener?.('voiceschanged', finish);
    setTimeout(finish, timeout);
  });
}

function pieces(s: string, re: RegExp): string[] {
  return s.match(re) ?? [s];
}

/**
 * Cut text into short utterances at sentence ends, then at commas, then at
 * spaces; never inside a word. Chrome stops speaking part way through a long
 * utterance, so nothing longer than `max` is handed to it.
 */
export function chunkText(text: string, max = 180): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= max) return [clean];
  const small: string[] = [];
  for (const sentence of pieces(clean, /[^.!?।॥]+[.!?।॥]*["'”’)\]]*\s*|[.!?।॥]+\s*/g)) {
    if (sentence.length <= max) {
      small.push(sentence);
      continue;
    }
    for (const clause of pieces(sentence, /[^,;:—]+[,;:—]*\s*|[,;:—]+\s*/g)) {
      if (clause.length <= max) small.push(clause);
      else small.push(...pieces(clause, /\S+\s*/g));
    }
  }
  // join neighbours again while they fit: fewer utterances, fewer gaps
  const out: string[] = [];
  let cur = '';
  for (const p of small) {
    if (cur && (cur + p).trimEnd().length > max) {
      out.push(cur.trim());
      cur = '';
    }
    cur += p;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/**
 * What is said for a verse, in order: the chapter ("John 3", at the start of a
 * chapter), the section heading, a Psalm's title, the verse number, the text.
 */
export function verseSpeech(verse: Verse, opts: { heading?: boolean; chapterLabel?: string; number?: boolean } = {}): string[] {
  return [
    opts.chapterLabel,
    opts.heading ? verse.heading : undefined,
    verse.superscription,
    opts.number ? verse.id.replace('-', ' – ') : undefined,
    verse.lead,
    verse.text,
  ].filter((s): s is string => !!s && !!s.trim());
}

/** The verse record a reference points at: its own, or the bridge it falls in. */
export function findVerse(book: Book, r: Ref): Verse | undefined {
  const ch = book.chapters.find((c) => c.n === r.ch);
  return ch?.verses.find((x) => x.n === r.v) ?? ch?.verses.find((x) => x.n <= r.v && (x.end ?? x.n) >= r.v);
}

function neighbour(book: Book, r: Ref, dir: 1 | -1): Ref | null {
  const ci = book.chapters.findIndex((c) => c.n === r.ch);
  if (ci < 0) return null;
  const ch = book.chapters[ci];
  const v = findVerse(book, r);
  const vi = v ? ch.verses.indexOf(v) : -1;
  if (vi < 0) return null;
  const same = ch.verses[vi + dir];
  if (same) return { book: book.code, ch: ch.n, v: same.n };
  const other = book.chapters[ci + dir];
  const edge = other && (dir === 1 ? other.verses[0] : other.verses[other.verses.length - 1]);
  return edge ? { book: book.code, ch: other.n, v: edge.n } : null;
}

/** The next verse in the loaded book (into the next chapter), or null after its last one. */
export function nextVerseRef(book: Book, r: Ref): Ref | null {
  return neighbour(book, r, 1);
}

/** The verse before, or null at the first one of the loaded book. */
export function prevVerseRef(book: Book, r: Ref): Ref | null {
  return neighbour(book, r, -1);
}

/**
 * Plain text for the voice: no Markdown marks or link targets, no Hebrew or
 * Greek letters (an Indian-language voice cannot read them) and no Strong's numbers.
 */
export function speakable(text: string): string {
  return text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[\u0370-\u03FF\u1F00-\u1FFF\u0590-\u05FF\uFB1D-\uFB4F]+/g, ' ')
    .replace(/\b[GH]\d{1,5}[a-z]?\b/g, ' ')
    .replace(/[*_#`]/g, '')
    .replace(/\(\s*[,;·\s]*\)/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/ ([,.;:!?])/g, '$1')
    .trim();
}

const SCRIPTS: Record<string, RegExp> = {
  ta: /[\u0B80-\u0BFF]/,
  hi: /[\u0900-\u097F]/,
  ml: /[\u0D00-\u0D7F]/,
  pa: /[\u0A00-\u0A7F]/,
};

/**
 * The language to read `text` in: `lang`, or English when the text has no
 * letter of that language's script (notes that are not translated yet).
 */
export function guessLang(text: string, lang: string): string {
  const script = SCRIPTS[lang.split('-')[0].toLowerCase()];
  return script && !script.test(text) ? 'en' : lang;
}

const bare = (s: string): string[] => Array.from(s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, ''));

function distance(a: string[], b: string[]): number {
  let prev = b.map((_, i) => i + 1);
  for (let i = 0; i < a.length; i++) {
    const row: number[] = [];
    for (let j = 0; j < b.length; j++) {
      const left = j ? row[j - 1] : i + 1;
      const diag = j ? prev[j - 1] : i;
      row.push(Math.min(prev[j] + 1, left + 1, diag + (a[i] === b[j] ? 0 : 1)));
    }
    prev = row;
  }
  return b.length ? prev[b.length - 1] : a.length;
}

/**
 * "Say the word": where in the verse's words is what the reader said? `heard`
 * is the recogniser's guesses, best first. Spaces and punctuation are ignored,
 * since a recogniser joins and splits words differently from the printed text;
 * failing an exact run of words, the single closest word is taken.
 * Returns the first and last word index, or null.
 */
export function matchSpoken(heard: string[], words: string[]): { a: number; b: number } | null {
  const w = words.map(bare);
  const said = heard.map(bare).filter((h) => h.length);
  for (const h of said) {
    const want = h.join('');
    for (let a = 0; a < w.length; a++) {
      let run = '';
      for (let b = a; b < w.length && run.length < want.length; b++) {
        run += w[b].join('');
        if (run === want && run) return { a, b };
      }
    }
  }
  let best: { i: number; d: number } | null = null;
  for (const h of said) {
    w.forEach((x, i) => {
      if (!x.length) return;
      const d = distance(h, x);
      if (d <= Math.max(1, Math.floor(Math.max(h.length, x.length) / 3)) && (!best || d < best.d)) best = { i, d };
    });
  }
  const found = best as { i: number; d: number } | null;
  return found ? { a: found.i, b: found.i } : null;
}
