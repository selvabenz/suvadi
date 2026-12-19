<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Lang, Selection } from '../types';
  import type { ExplainParts } from '../ai';
  import { t, type StringKey } from '../i18n';
  import Icon from './Icon.svelte';
  import SpeakButton from './SpeakButton.svelte';
  import { guessLang, speakable } from '../speech';

  // The top of the study sheet in explain mode: what was picked, the
  // original-language words behind it (ULT, from `aligned`), and the AI's
  // explanation, asked for as soon as the sheet opens. The explanation comes in
  // three parts, each in its own coloured card; a reply that does not follow
  // the format is shown whole in one plain card. Follow-up questions go to the
  // separate Dig deeper chat.
  let {
    sel,
    question,
    lang,
    textLang,
    hasAlignment,
    aiEnabled,
    busy,
    reply,
    parts,
    error,
    onRetry,
    onDeeper,
    aligned,
  }: {
    sel: Selection | null;
    /** The reader's own spoken question, when that is what was asked. */
    question?: string;
    lang: Lang;
    textLang: string;
    /** This translation carries Hebrew/Greek word alignment (the ULT). */
    hasAlignment: boolean;
    aiEnabled: boolean;
    busy: boolean;
    reply: string;
    /** The reply split into its three parts, when it follows the format. */
    parts: ExplainParts | null;
    error: string;
    onRetry: () => void;
    onDeeper: () => void;
    /** The aligned original-language words for the selection (ULT only). */
    aligned?: Snippet;
  } = $props();

  const SECTIONS: { key: keyof ExplainParts; kind: string; icon: string; label: StringKey }[] = [
    { key: 'one', kind: 'one', icon: 'bolt', label: 'secOneLine' },
    { key: 'context', kind: 'ctx', icon: 'book', label: 'secContext' },
    { key: 'words', kind: 'wrd', icon: 'word', label: 'secWords' },
  ];

  /** The answer for the voice: the Bible's language, or English where it came in English. */
  function speech() {
    const texts = parts ? SECTIONS.map((s) => parts[s.key]) : [reply];
    return texts.map((s) => speakable(s ?? '')).filter(Boolean).map((text) => ({ text, lang: guessLang(text, textLang) }));
  }
</script>

<div class="explain">
  {#if sel || aligned}
    <div class="picked card tint-b">
      <div class="head">
        <Icon name="word" size={18} />
        {#if sel}
          <span class="lab">{t(lang, 'selected')}</span>
          <mark lang={textLang}>{sel.text}</mark>
        {/if}
      </div>
      {#if aligned}
        {@render aligned()}
      {:else if sel && !hasAlignment}
        <p class="muted small">{t(lang, 'noAlignment')}</p>
      {/if}
    </div>
  {/if}

  <div class="ai" aria-live="polite">
    {#if !aiEnabled}
      <p class="muted small">{t(lang, 'aiNotSet')}</p>
    {:else if busy}
      <!-- the three cards wait in outline, so the page does not jump when the answer arrives -->
      {#each SECTIONS as s}
        <section class="sec {s.kind} waiting">
          <h2><span class="ic"><Icon name={s.icon} size={18} /></span>{t(lang, s.label)}</h2>
          <div class="bar"></div>
          {#if s.key !== 'one'}<div class="bar short"></div>{/if}
        </section>
      {/each}
      <p class="muted small status">{t(lang, 'explaining')}</p>
    {:else if error}
      <p class="err small">{error}</p>
      <button class="btn small" onclick={onRetry}>{t(lang, 'retry')}</button>
    {:else if reply}
      {#if question}
        <p class="asked"><span class="lab">{t(lang, 'yourQuestion')}</span> <span lang={textLang}>{question}</span></p>
      {/if}
      {#if parts}
        {#each SECTIONS as s}
          {#if parts[s.key]}
            <section class="sec {s.kind}">
              <h2><span class="ic"><Icon name={s.icon} size={18} /></span>{t(lang, s.label)}</h2>
              <p>{parts[s.key]}</p>
            </section>
          {/if}
        {/each}
      {:else}
        <p class="reply">{reply}</p>
      {/if}
      <div class="after">
        <SpeakButton {speech} speechLang={textLang} {lang} size={18} cls="btn hear" label />
        <button class="btn primary deeper" onclick={onDeeper}>
          <Icon name="sparkle" size={18} /> {t(lang, 'digDeeper')}
        </button>
      </div>
    {/if}
  </div>
</div>

<style>
  .explain { margin-bottom: 16px; }
  .picked { margin-bottom: 12px; }
  .head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; color: var(--accent); }
  .lab { font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--fg-muted); }
  mark { background: var(--mark); color: var(--fg); border-radius: 4px; padding: 1px 4px; font-size: calc(16px * var(--font-scale)); }
  .muted.small { margin: 0 0 8px; }
  .ai { display: flex; flex-direction: column; gap: 12px; }

  /* One card per part. Each takes a hue and mixes it with the theme's own
     colours, so the cards sit well in every theme, light or dark. */
  .sec {
    --hue: var(--fg-muted);
    border-radius: 18px;
    padding: 14px 16px 16px;
    background: color-mix(in srgb, var(--hue) 16%, var(--bg-elev));
  }
  .sec.one { --hue: #e89a00; }
  .sec.ctx { --hue: #2f7bf6; }
  .sec.wrd { --hue: #1fa35a; }
  .sec h2 {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0 0 10px;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: color-mix(in srgb, var(--hue) 45%, var(--fg));
  }
  .ic {
    width: 32px; height: 32px;
    flex: none;
    display: flex; align-items: center; justify-content: center;
    border-radius: 10px;
    background: color-mix(in srgb, var(--hue) 30%, var(--bg-elev));
  }
  .sec p { margin: 0; white-space: pre-wrap; line-height: 1.6; font-size: calc(15px * var(--font-scale)); color: var(--fg); }
  .sec.one p { font-size: calc(18px * var(--font-scale)); font-weight: 600; line-height: 1.45; }

  .waiting .bar { height: 12px; border-radius: 6px; background: color-mix(in srgb, var(--hue) 28%, var(--bg-elev)); animation: pulse 1s ease-in-out infinite alternate; }
  .waiting .bar.short { width: 60%; margin-top: 8px; }
  .status { text-align: center; margin: 0; }
  @keyframes pulse { from { opacity: 0.35; } to { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .waiting .bar { animation: none; } }

  .reply { white-space: pre-wrap; background: var(--accent-soft); border-radius: 12px; padding: 10px 12px; margin: 0; line-height: 1.6; }
  .err { color: var(--wj); margin: 0; }
  .after { display: flex; gap: 8px; align-self: stretch; }
  .after :global(.hear) { flex: none; min-height: 48px; border-radius: 16px; }
  .deeper { flex: 1; min-height: 48px; border-radius: 16px; font-weight: 600; }
  .asked { margin: 0 0 10px; font-size: calc(15px * var(--font-scale)); }
  .asked .lab { margin-right: 6px; }
</style>
