import { describe, expect, it } from 'vitest';
import { chunkText, findVerse, guessLang, langTag, matchSpoken, nextVerseRef, pickVoice, prevVerseRef, speakable, verseSpeech, voicesFor } from '../speech';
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

describe('voicesFor / pickVoice', () => {
  const voices = [
    { voiceURI: 'en1', name: 'English', lang: 'en-US', localService: true },
    { voiceURI: 'ta-net', name: 'Tamil online', lang: 'ta-IN', localService: false },
    { voiceURI: 'ta-lk', name: 'Tamil LK', lang: 'ta-LK', localService: true },
    { voiceURI: 'ta-local', name: 'Tamil', lang: 'ta_IN', localService: true },
  ];
  it('lists a language\'s voices, on-device and same region first', () => {
    expect(voicesFor(voices, 'ta').map((x) => x.voiceURI)).toEqual(['ta-local', 'ta-lk', 'ta-net']);
  });
  it('takes the chosen voice when the device still has it', () => {
    expect(pickVoice(voices, 'ta', 'ta-net')?.voiceURI).toBe('ta-net');
    expect(pickVoice(voices, 'ta', 'gone')?.voiceURI).toBe('ta-local');
    expect(pickVoice(voices, 'ta', 'en1')?.voiceURI).toBe('ta-local');
  });
  it('gives none for a language the device cannot speak', () => {
    expect(pickVoice(voices, 'pa')).toBeNull();
    expect(pickVoice([], 'ta')).toBeNull();
  });
});

describe('chunkText', () => {
  it('leaves a short verse whole', () => {
    expect(chunkText('ஆதியிலே தேவன் வானத்தையும்\nபூமியையும் படைத்தார்.')).toEqual(['ஆதியிலே தேவன் வானத்தையும் பூமியையும் படைத்தார்.']);
    expect(chunkText('  ')).toEqual([]);
  });
  it('cuts at sentence ends, the danda included, and loses nothing', () => {
    const text = 'आदि में परमेश्‍वर ने आकाश और पृथ्वी की सृष्टि की। पृथ्वी बेडौल और सुनसान पड़ी थी। और गहरे जल के ऊपर अंधियारा था।';
    const out = chunkText(text, 60);
    expect(out).toEqual(['आदि में परमेश्‍वर ने आकाश और पृथ्वी की सृष्टि की।', 'पृथ्वी बेडौल और सुनसान पड़ी थी।', 'और गहरे जल के ऊपर अंधियारा था।']);
  });
  it('joins short sentences while they fit', () => {
    expect(chunkText('One. Two. Three. Four.', 12)).toEqual(['One. Two.', 'Three. Four.']);
  });
  it('cuts a long sentence at commas, then at spaces, never inside a word', () => {
    const text = 'alpha beta gamma, delta epsilon zeta eta theta iota kappa lambda';
    const out = chunkText(text, 20);
    expect(out.every((c) => c.length <= 20)).toBe(true);
    expect(out.join(' ')).toBe(text);
    expect(out[0]).toBe('alpha beta gamma,');
  });
  it('keeps a word longer than the limit in one piece', () => {
    expect(chunkText('a supercalifragilistic b', 10)).toEqual(['a', 'supercalifragilistic', 'b']);
  });
});

describe('verseSpeech', () => {
  const verse = v(1, 'The text.', { heading: 'A heading', superscription: 'A psalm of David.' });
  it('says only the title and the text by default', () => {
    expect(verseSpeech(verse)).toEqual(['A psalm of David.', 'The text.']);
  });
  it('adds the chapter, the heading and the number when asked', () => {
    expect(verseSpeech(verse, { chapterLabel: 'Psalms 3', heading: true, number: true })).toEqual(['Psalms 3', 'A heading', 'A psalm of David.', '1', 'The text.']);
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

describe('speakable', () => {
  it('removes Markdown marks and link targets', () => {
    expect(speakable('**Paul** uses a [metaphor](rc://en/ta/man/translate/figs-metaphor) here.')).toBe('Paul uses a metaphor here.');
  });
  it('removes Greek, Hebrew and Strong\'s numbers', () => {
    expect(speakable('The word λόγος (G3056) means word; בְּרֵאשִׁית H7225 is first.')).toBe('The word means word; is first.');
  });
});

describe('guessLang', () => {
  it('reads an untranslated note in English', () => {
    expect(guessLang('Paul speaks of faith.', 'ta')).toBe('en');
    expect(guessLang('பவுல் விசுவாசத்தைப் பற்றி பேசுகிறார்.', 'ta')).toBe('ta');
    expect(guessLang('Paul (பவுல்)', 'ta')).toBe('ta');
    expect(guessLang('Anything', 'en')).toBe('en');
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
