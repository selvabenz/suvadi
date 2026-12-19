<script lang="ts">
  import type { Lang } from '../types';
  import { t, type StringKey } from '../i18n';
  import { speaker, type HearError } from '../speaker.svelte';
  import Icon from './Icon.svelte';

  // Dictation: a microphone that listens for one phrase. It renders nothing
  // where the browser cannot listen (Firefox).
  let {
    speechLang,
    lang,
    label = 'askByVoice',
    size = 18,
    cls = 'iconbtn',
    listening = $bindable(false),
    onInterim,
    onFinal,
  }: {
    /** The language the reader will speak. */
    speechLang: string;
    lang: Lang;
    label?: StringKey;
    size?: number;
    cls?: string;
    listening?: boolean;
    onInterim?: (text: string) => void;
    /** What was said: the recogniser's guesses, best first. */
    onFinal: (alternatives: string[]) => void;
  } = $props();

  const ERR: Record<HearError, StringKey> = { denied: 'micDenied', nospeech: 'micNothing', network: 'micOffline', failed: 'micFailed' };
  let stop: (() => void) | null = null;

  function toggle(e: Event) {
    e.stopPropagation();
    if (listening) {
      stop?.();
      return;
    }
    listening = true;
    stop = speaker.hear(speechLang, {
      onInterim,
      onFinal,
      onError: (kind) => speaker.notify(t(lang, ERR[kind])),
      onEnd: () => {
        listening = false;
        stop = null;
      },
    });
  }

  $effect(() => () => stop?.());
</script>

{#if speaker.canHear}
  <button type="button" class="{cls} mic" class:on={listening} onclick={toggle} aria-pressed={listening} aria-label={t(lang, listening ? 'micStop' : label)} title={t(lang, listening ? 'micStop' : label)}>
    <Icon name="mic" {size} />
  </button>
  <span class="sr-only" role="status">{listening ? t(lang, 'micListening') : ''}</span>
{/if}

<style>
  .mic.on { color: var(--heart); animation: pulse 1.2s ease-in-out infinite; }
  @keyframes pulse {
    0%, 100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--heart) 45%, transparent); }
    50% { box-shadow: 0 0 0 7px transparent; }
  }
  @media (prefers-reduced-motion: reduce) {
    .mic.on { animation: none; outline: 2px solid var(--heart); }
  }
</style>
