import { langTag } from './speech';

// The app's ear: dictation through the browser's SpeechRecognition. In Chrome
// the browser sends the sound to its maker's speech service to turn it into
// text (Settings says so).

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
  // The Android app has no dictation: it has no microphone permission, and a
  // WebView has no speech service behind this API.
  if (__NATIVE__) return null;
  const g = globalThis as unknown as Record<string, unknown>;
  return (g.SpeechRecognition ?? g.webkitSpeechRecognition ?? null) as (new () => Recogniser) | null;
}

class Speaker {
  /** Shows a short message to the reader (the app's toast); set once by App. */
  notify: (msg: string) => void = () => {};
  #stopHearing: (() => void) | null = null;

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
