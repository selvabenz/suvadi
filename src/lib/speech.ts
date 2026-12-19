import type { Book, Ref, Verse } from './types';

// Speech helpers that need no browser: the language tag a recogniser is given,
// matching a spoken word to the verse, and the verse before and after.

const TAGS: Record<string, string> = { ta: 'ta-IN', hi: 'hi-IN', ml: 'ml-IN', pa: 'pa-IN' };

/** "ta" -> "ta-IN"; English follows the device's own English, else Indian English. */
export function langTag(lang: string, deviceLang = typeof navigator !== 'undefined' ? navigator.language : ''): string {
  const norm = lang.replace('_', '-');
  if (norm.includes('-')) return norm;
  const base = norm.toLowerCase();
  if (base === 'en') return /^en-/i.test(deviceLang) ? deviceLang : 'en-IN';
  return TAGS[base] ?? norm;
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
