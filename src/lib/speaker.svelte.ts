import { chunkText, langTag, pickVoice, speechSupported } from './speech';

// The one voice of the app, and its one ear. Whatever starts speaking (the
// reader, a study section, the voice test in Settings) stops what was speaking
// before, and `activeId` tells every button whether it is the one playing.
//
// Reading aloud uses the device's own voices and stays on the device.
// Dictation does not, in Chrome: the browser sends the sound to its maker's
// speech service (Settings says so).

/** A stretch of text in a language of its own (an English note inside a Tamil page). */
export interface Segment {
  text: string;
  lang: string;
}
export type Speech = string | (string | Segment)[];

export interface SayOptions {
  /** Language of the text ("ta", "hi", "en", ...), where a segment names none. */
  lang: string;
  /** The reader's chosen voice (voiceURI) per language. */
  voices?: Record<string, string>;
  rate?: number;
  /** Everything was spoken (not called when stopped or replaced). */
  onDone?: () => void;
  onError?: () => void;
}

export type HearError = 'denied' | 'nospeech' | 'network' | 'failed';

export interface HearHandlers {
  /** The words heard so far, while the reader is still speaking. */
  onInterim?: (text: string) => void;
  /** What was said: the recogniser's guesses, best first. */
  onFinal: (alternatives: string[]) => void;
  onError?: (kind: HearError) => void;
  /** Listening is over, however it ended. */
  onEnd?: () => void;
}

// The parts of SpeechRecognition used here (TypeScript's DOM types do not all have it).
interface Recogniser {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}

function recogniser(): (new () => Recogniser) | null {
  const g = globalThis as unknown as Record<string, unknown>;
  return (g.SpeechRecognition ?? g.webkitSpeechRecognition ?? null) as (new () => Recogniser) | null;
}

class Speaker {
  activeId = $state('');
  /** Shows a short message to the reader (the app's toast); set once by App. */
  notify: (msg: string) => void = () => {};
  // Every say() and stop() starts a new generation: events of an older one are ignored.
  #gen = 0;
  // Chrome can drop an utterance that nothing refers to before it has ended.
  #keep: SpeechSynthesisUtterance | null = null;
  #stopHearing: (() => void) | null = null;

  get canSpeak(): boolean {
    return speechSupported();
  }

  say(id: string, speech: Speech, opts: SayOptions) {
    if (!speechSupported()) {
      opts.onError?.();
      return;
    }
    this.#stopHearing?.();
    const synth = window.speechSynthesis;
    const gen = ++this.#gen;
    const busy = synth.speaking || synth.pending;
    synth.cancel();
    const units = [speech].flat().flatMap((s) => {
      const seg = typeof s === 'string' ? { text: s, lang: opts.lang } : s;
      return chunkText(seg.text).map((text) => ({ text, lang: seg.lang }));
    });
    const all = synth.getVoices();
    this.activeId = id;
    let i = 0;
    const next = () => {
      if (gen !== this.#gen) return;
      if (i >= units.length) {
        this.activeId = '';
        this.#keep = null;
        opts.onDone?.();
        return;
      }
      const unit = units[i++];
      const voice = pickVoice(all, unit.lang, opts.voices?.[unit.lang]);
      const u = new SpeechSynthesisUtterance(unit.text);
      // The language is always set: some phones list no voices yet speak it.
      u.lang = voice ? voice.lang.replace('_', '-') : langTag(unit.lang);
      if (voice) u.voice = voice;
      u.rate = opts.rate ?? 1;
      u.onend = next;
      u.onerror = (e) => {
        if (gen !== this.#gen || e.error === 'interrupted' || e.error === 'canceled') return;
        this.#gen++;
        this.activeId = '';
        this.#keep = null;
        opts.onError?.();
      };
      this.#keep = u;
      synth.speak(u);
    };
    // Straight after a cancel Chrome can lose the next utterance; with nothing
    // to cancel, speak at once (an iPhone only speaks inside the tap itself).
    if (busy || !units.length) setTimeout(next, 60);
    else next();
  }

  stop() {
    this.#gen++;
    this.activeId = '';
    this.#keep = null;
    if (speechSupported()) window.speechSynthesis.cancel();
  }

  /** Dictation exists in Chrome, Edge and Safari; not in Firefox. */
  get canHear(): boolean {
    return !!recogniser();
  }

  /** Listen for one phrase in `lang`. Returns a function that stops listening. */
  hear(lang: string, h: HearHandlers): () => void {
    const R = recogniser();
    if (!R) {
      h.onError?.('failed');
      h.onEnd?.();
      return () => {};
    }
    this.stop();
    this.#stopHearing?.();
    const rec = new R();
    rec.lang = langTag(lang);
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    rec.continuous = false;
    let got = false;
    let silent = false; // stopped by the reader, or an error already reported
    let over = false;
    rec.onresult = (e) => {
      if (got || over) return;
      let interim = '';
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          const alts = Array.from({ length: r.length }, (_, k) => r[k].transcript.trim()).filter(Boolean);
          if (alts.length) {
            got = true;
            h.onFinal(alts);
            return;
          }
        } else interim += r[0]?.transcript ?? '';
      }
      if (interim.trim()) h.onInterim?.(interim.trim());
    };
    rec.onerror = (e) => {
      if (silent || got || e.error === 'aborted') return;
      silent = true;
      h.onError?.(
        e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'denied'
          : e.error === 'no-speech' ? 'nospeech'
          : e.error === 'network' ? 'network'
          : 'failed',
      );
    };
    const end = () => {
      if (over) return;
      over = true;
      if (this.#stopHearing === stop) this.#stopHearing = null;
      if (!got && !silent) h.onError?.('nospeech');
      h.onEnd?.();
    };
    rec.onend = end;
    const stop = () => {
      silent = true;
      try {
        rec.abort();
      } catch { /* not started */ }
      end();
    };
    this.#stopHearing = stop;
    try {
      rec.start();
    } catch {
      silent = true;
      h.onError?.('failed');
      end();
    }
    return stop;
  }
}

export const speaker = new Speaker();
