import { describe, expect, it } from 'vitest';
import { findVerse, langTag, matchSpoken, nextVerseRef, prevVerseRef } from '../speech';
import type { Book, Verse } from '../types';

const v = (n: number, text = `verse ${n}`, extra: Partial<Verse> = {}): Verse => ({ n, id: String(n), text, ...extra });
const book: Book = {
  code: 'LUK',
  names: {},
  intro: [],
  chapters: [
    { n: 1, verses: [v(67), { n: 68, id: '68-79', end: 79, text: 'bridge' }, v(80)] },
    { n: 2, verses: [v(1), v(2)] },
  ],
};

describe('langTag', () => {
  it('gives Indian-language voices their region', () => {
    expect(langTag('ta')).toBe('ta-IN');
    expect(langTag('hi')).toBe('hi-IN');
    expect(langTag('ml')).toBe('ml-IN');
    expect(langTag('pa')).toBe('pa-IN');
  });
  it('follows the device for English, else Indian English', () => {
    expect(langTag('en', 'en-GB')).toBe('en-GB');
    expect(langTag('en', 'ta-IN')).toBe('en-IN');
    expect(langTag('en', '')).toBe('en-IN');
  });
  it('keeps a full tag and repairs an underscore', () => {
    expect(langTag('ta_IN')).toBe('ta-IN');
    expect(langTag('en-US', 'en-GB')).toBe('en-US');
  });
});

describe('findVerse / nextVerseRef / prevVerseRef', () => {
  it('finds a verse inside a bridge', () => {
    expect(findVerse(book, { book: 'LUK', ch: 1, v: 70 })?.id).toBe('68-79');
    expect(findVerse(book, { book: 'LUK', ch: 3, v: 1 })).toBeUndefined();
  });
  it('steps over a bridge as one verse', () => {
    expect(nextVerseRef(book, { book: 'LUK', ch: 1, v: 67 })).toEqual({ book: 'LUK', ch: 1, v: 68 });
    expect(nextVerseRef(book, { book: 'LUK', ch: 1, v: 72 })).toEqual({ book: 'LUK', ch: 1, v: 80 });
    expect(prevVerseRef(book, { book: 'LUK', ch: 1, v: 80 })).toEqual({ book: 'LUK', ch: 1, v: 68 });
  });
  it('crosses into the next and the previous chapter', () => {
    expect(nextVerseRef(book, { book: 'LUK', ch: 1, v: 80 })).toEqual({ book: 'LUK', ch: 2, v: 1 });
    expect(prevVerseRef(book, { book: 'LUK', ch: 2, v: 1 })).toEqual({ book: 'LUK', ch: 1, v: 80 });
  });
  it('gives null at the ends of the loaded book', () => {
    expect(nextVerseRef(book, { book: 'LUK', ch: 2, v: 2 })).toBeNull();
    expect(prevVerseRef(book, { book: 'LUK', ch: 1, v: 67 })).toBeNull();
  });
});

describe('matchSpoken', () => {
  const words = ['In', 'the', 'beginning', 'was', 'the', 'Word,'];
  it('finds a word and a run of words, ignoring case and punctuation', () => {
    expect(matchSpoken(['word'], words)).toEqual({ a: 5, b: 5 });
    expect(matchSpoken(['The beginning.'], words)).toEqual({ a: 1, b: 2 });
  });
  it('matches words the recogniser joined or split', () => {
    const ta = ['ஆதியிலே', 'வார்த்தை', 'இருந்தது'];
    expect(matchSpoken(['வார்த்தைஇருந்தது'], ta)).toEqual({ a: 1, b: 2 });
    expect(matchSpoken(['ஆதி யிலே'], ta)).toEqual({ a: 0, b: 0 });
  });
  it('tries the later guesses, then the closest word', () => {
    expect(matchSpoken(['bird', 'word'], words)).toEqual({ a: 5, b: 5 });
    expect(matchSpoken(['begining'], words)).toEqual({ a: 2, b: 2 });
  });
  it('gives null when nothing is close', () => {
    expect(matchSpoken(['elephant'], words)).toBeNull();
    expect(matchSpoken([''], words)).toBeNull();
    expect(matchSpoken([], words)).toBeNull();
  });
});
