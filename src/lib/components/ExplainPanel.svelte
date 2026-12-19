<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Lang, Selection } from '../types';
  import { t } from '../i18n';
  import Icon from './Icon.svelte';

  // The top of the study sheet in explain mode: what was circled, what the
  // original-language words behind it are (ULT, from `aligned`), and the AI's
  // explanation, asked for as soon as the sheet opens. Follow-up questions go
  // to the separate Dig deeper chat.
  let {
    sel,
    lang,
    textLang,
    hasAlignment,
    aiEnabled,
    busy,
    reply,
    error,
    onRetry,
    onDeeper,
    aligned,
  }: {
    sel: Selection | null;
    lang: Lang;
    textLang: string;
    /** This translation carries Hebrew/Greek word alignment (the ULT). */
    hasAlignment: boolean;
    aiEnabled: boolean;
    busy: boolean;
    reply: string;
    error: string;
    onRetry: () => void;
    onDeeper: () => void;
    /** The aligned original-language words for the selection (ULT only). */
    aligned?: Snippet;
  } = $props();
</script>

<div class="explain card tint-b">
  <div class="head">
    <Icon name="sparkle" size={18} />
    {#if sel}
      <span class="lab">{t(lang, 'selected')}</span>
      <mark lang={textLang}>{sel.text}</mark>
    {:else}
      <span class="lab">{t(lang, 'wholeVerse')}</span>
    {/if}
  </div>
  {#if aligned}
    {@render aligned()}
  {:else if sel && !hasAlignment}
    <p class="muted small">{t(lang, 'noAlignment')}</p>
  {/if}
  <div class="ai" aria-live="polite">
    {#if !aiEnabled}
      <p class="muted small">{t(lang, 'aiNotSet')}</p>
    {:else if busy}
      <p class="muted thinking"><span class="dot"></span>{t(lang, 'explaining')}</p>
    {:else if error}
      <p class="err small">{error}</p>
      <button class="btn small" onclick={onRetry}>{t(lang, 'retry')}</button>
    {:else if reply}
      <p class="reply">{reply}</p>
      <button class="btn primary small deeper" onclick={onDeeper}>
        <Icon name="sparkle" size={16} /> {t(lang, 'digDeeper')}
      </button>
    {/if}
  </div>
</div>

<style>
  .explain { margin-bottom: 16px; }
  .head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; color: var(--accent); }
  .lab { font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--fg-muted); }
  mark { background: var(--mark); color: var(--fg); border-radius: 4px; padding: 1px 4px; font-size: calc(16px * var(--font-scale)); }
  .muted.small { margin: 0 0 8px; }
  .ai { margin: 4px 0 8px; }
  .reply { white-space: pre-wrap; background: var(--accent-soft); border-radius: 12px; padding: 10px 12px; margin: 10px 0; line-height: 1.6; }
  .err { color: var(--wj); margin: 8px 0; }
  .thinking { display: flex; align-items: center; gap: 8px; margin: 10px 0; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); animation: pulse 1s ease-in-out infinite alternate; }
  @keyframes pulse { from { opacity: 0.3; } to { opacity: 1; } }
</style>
