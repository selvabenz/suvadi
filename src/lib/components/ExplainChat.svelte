<script lang="ts">
  import { tick } from 'svelte';
  import type { ChatMsg, Lang } from '../types';
  import { t } from '../i18n';
  import Icon from './Icon.svelte';
  import SpeakButton from './SpeakButton.svelte';
  import MicButton from './MicButton.svelte';
  import { modal } from '../a11y';
  import { guessLang, speakable } from '../speech';

  // Dig deeper: a separate chat about the verse, opened from the explain panel.
  // It starts with the explanation the reader already saw; the AI service keeps
  // the conversation per reader, so follow-ups build on earlier answers.
  let {
    title,
    lang,
    textLang,
    messages,
    busy,
    onSend,
    onClose,
  }: {
    title: string;
    lang: Lang;
    /** The language of the open Bible: answers come in it, and questions are spoken in it. */
    textLang: string;
    messages: ChatMsg[];
    busy: boolean;
    onSend: (message: string) => void;
    onClose: () => void;
  } = $props();

  let message = $state('');
  let list: HTMLElement | undefined = $state();
  let input: HTMLInputElement | undefined = $state();

  $effect(() => {
    void messages.length;
    void busy;
    tick().then(() => list?.scrollTo({ top: list.scrollHeight, behavior: 'smooth' }));
  });

  $effect(() => {
    input?.focus();
  });

  function submit(e: Event) {
    e.preventDefault();
    const m = message.trim();
    if (busy || !m) return;
    message = '';
    onSend(m);
  }
</script>

<div class="chat" use:modal role="dialog" aria-modal="true" aria-label={`${t(lang, 'digDeeper')} · ${title}`}>
  <header class="phead">
    <button class="pill back" onclick={onClose} aria-label={t(lang, 'back')}>
      <Icon name="chevron-left" size={18} /><span>{t(lang, 'back')}</span>
    </button>
    <div class="ptitle">
      <span class="pt"><Icon name="sparkle" size={18} /> {t(lang, 'digDeeper')}</span>
      <h1>{title}</h1>
    </div>
  </header>

  <div class="msgs" bind:this={list} aria-live="polite">
    <p class="muted small intro">{t(lang, 'chatIntro')}</p>
    {#each messages as m}
      <p class="msg" class:me={m.me} class:err={m.error}>{m.text}{#if !m.me && !m.error} <SpeakButton speech={() => { const text = speakable(m.text); return [{ text, lang: guessLang(text, textLang) }]; }} speechLang={textLang} {lang} size={15} cls="iconbtn hear" />{/if}</p>
    {/each}
    {#if busy}
      <p class="msg thinking"><span class="dot"></span>{t(lang, 'asking')}</p>
    {/if}
  </div>

  <form class="bar" onsubmit={submit}>
    <input
      type="text"
      bind:this={input}
      bind:value={message}
      placeholder={t(lang, 'chatPlaceholder')}
      disabled={busy}
      aria-label={t(lang, 'chatPlaceholder')}
    />
    <MicButton speechLang={textLang} {lang} label="speakQuestion" onInterim={(s) => (message = s)} onFinal={(a) => (message = a[0])} />
    <button class="btn primary small" type="submit" disabled={busy || !message.trim()} aria-label={t(lang, 'ask')}>
      <Icon name="sparkle" size={16} /> {t(lang, 'ask')}
    </button>
  </form>
</div>

<style>
  .chat {
    position: absolute;
    inset: 0;
    z-index: 31;
    background: var(--bg);
    display: flex;
    flex-direction: column;
    padding: calc(var(--safe-top) + 10px) 16px calc(var(--safe-bottom) + 12px);
    animation: slide 0.2s ease-out;
  }
  @keyframes slide { from { transform: translateX(24px); opacity: 0.6; } to { transform: none; opacity: 1; } }
  .phead { display: grid; grid-template-columns: 1fr auto 1fr; align-items: start; gap: 8px; margin-bottom: 10px; }
  .back { justify-self: start; padding: 0 14px 0 8px; gap: 2px; font-size: 15px; }
  .ptitle { grid-column: 2; display: flex; flex-direction: column; align-items: center; text-align: center; padding-top: 2px; }
  .pt { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; color: var(--fg-muted); }
  .ptitle h1 { font-size: 19px; font-weight: 700; margin: 2px 0 0; }
  .msgs {
    flex: 1;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
    overscroll-behavior: contain;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 4px 0 12px;
  }
  .intro { text-align: center; margin: 0 8px 4px; }
  .msg {
    margin: 0;
    max-width: 88%;
    align-self: flex-start;
    white-space: pre-wrap;
    line-height: 1.6;
    padding: 10px 12px;
    border-radius: 14px 14px 14px 4px;
    background: var(--accent-soft);
  }
  .msg.me { align-self: flex-end; border-radius: 14px 14px 4px 14px; background: var(--accent); color: var(--accent-fg); }
  .msg :global(.hear) { display: inline-flex; vertical-align: middle; width: 26px; height: 26px; }
  .msg.err { background: none; color: var(--wj); padding: 0 4px; }
  .thinking { display: flex; align-items: center; gap: 8px; color: var(--fg-muted); }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); animation: pulse 1s ease-in-out infinite alternate; }
  @keyframes pulse { from { opacity: 0.3; } to { opacity: 1; } }
  .bar { display: flex; gap: 8px; align-items: center; padding-top: 8px; border-top: 1px solid var(--line); }
  .bar input { flex: 1; min-width: 0; }
</style>
