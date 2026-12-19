<script lang="ts">
  import type { Lang } from '../types';
  import { t } from '../i18n';
  import { app } from '../state.svelte';
  import { speaker, type Speech } from '../speaker.svelte';
  import Icon from './Icon.svelte';

  // Read aloud: a loudspeaker that becomes a stop button while its text is read.
  // Only one thing is read at a time, and the reading stops when the button
  // goes away (another verse, another tab, the page closed).
  let {
    speech,
    speechLang,
    lang,
    size = 17,
    cls = 'iconbtn',
    label = false,
  }: {
    /** What to read; a function is asked only when the button is pressed. */
    speech: Speech | (() => Speech);
    /** The language the text is in (segments may name their own). */
    speechLang: string;
    lang: Lang;
    size?: number;
    cls?: string;
    /** Show the word "Listen" beside the icon. */
    label?: boolean;
  } = $props();

  const id = `speak-${Math.random().toString(36).slice(2)}`;
  const on = $derived(speaker.activeId === id);

  function toggle(e: Event) {
    e.stopPropagation();
    if (on) {
      speaker.stop();
      return;
    }
    speaker.say(id, typeof speech === 'function' ? speech() : speech, {
      lang: speechLang,
      voices: app.settings.listenVoices,
      rate: app.settings.listenRate,
      onError: () => speaker.notify(t(lang, 'listenFailed')),
    });
  }

  $effect(() => () => {
    if (speaker.activeId === id) speaker.stop();
  });
</script>

{#if speaker.canSpeak}
  <button type="button" class="{cls} speak" class:on onclick={toggle} aria-pressed={on} aria-label={t(lang, on ? 'listenStop' : 'listen')} title={t(lang, on ? 'listenStop' : 'listen')}>
    <Icon name={on ? 'stop' : 'volume'} {size} filled={on} />{#if label}<span>{t(lang, on ? 'listenStop' : 'listen')}</span>{/if}
  </button>
{/if}

<style>
  .speak.on { color: var(--accent); }
</style>
