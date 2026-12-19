<script lang="ts">
  import type { Lang } from '../types';
  import { t } from '../i18n';
  import Icon from './Icon.svelte';

  // The reader's own note on the verse: written here, saved on this device,
  // and shareable with the verse: a preview of what will be sent, then
  // WhatsApp, the phone's share menu, or the clipboard.
  let {
    initial,
    lang,
    autofocus = false,
    onSave,
    onShare,
    onWhatsApp,
    onCopy,
    verseText = '',
    refLabel = '',
    draft = $bindable(),
  }: {
    initial: string;
    lang: Lang;
    autofocus?: boolean;
    onSave: (text: string) => void;
    onShare: (note: string) => void;
    onWhatsApp: (note: string) => void;
    onCopy: (note: string) => void;
    /** The verse and its reference ("John 3:16 (ULT)"), shown in the share preview. */
    verseText?: string;
    refLabel?: string;
    /** The text being edited; the page reads it to save on close. */
    draft?: string;
  } = $props();

  // svelte-ignore state_referenced_locally
  let text = $state(initial);
  // svelte-ignore state_referenced_locally
  let saved = $state(initial);
  $effect(() => {
    draft = text;
  });

  const dirty = $derived(text.trim() !== saved.trim());

  function focus(node: HTMLTextAreaElement) {
    if (autofocus) setTimeout(() => node.focus(), 80);
  }
  function save() {
    if (!dirty) return;
    onSave(text);
    saved = text;
  }
  function remove() {
    text = '';
    onSave('');
    saved = '';
  }
</script>

<section class="sec">
  <header class="label"><Icon name="note" size={15} /><span>{t(lang, 'tabNotes')}</span></header>
  <div class="card note">
    <textarea rows="6" bind:value={text} placeholder={t(lang, 'notePlaceholder')} use:focus onblur={save} aria-label={t(lang, 'tabNotes')}></textarea>
    <div class="bar">
      <span class="muted hint">{t(lang, 'savedLocally')}</span>
      {#if saved}
        <button class="iconbtn" onclick={remove} aria-label={t(lang, 'delete')} title={t(lang, 'delete')}><Icon name="trash" size={18} /></button>
      {/if}
      <button class="btn primary small" onclick={save} disabled={!dirty}>{t(lang, 'save')}</button>
    </div>
  </div>
</section>

<section class="sec">
  <header class="label"><Icon name="share" size={15} /><span>{t(lang, 'share')}</span></header>
  {#if verseText || text.trim()}
    <div class="preview">
      {#if verseText}
        <p class="pv">{verseText}</p>
        <p class="pr">— {refLabel}</p>
      {/if}
      {#if text.trim()}<p class="pn" class:only={!verseText}>{text.trim()}</p>{/if}
    </div>
  {/if}
  <div class="share">
    <button class="act wa" onclick={() => { save(); onWhatsApp(text.trim()); }} title={t(lang, 'whatsapp')}>
      <span class="circle"><Icon name="whatsapp" size={27} stroke={1.6} /></span>
      <span class="al">WhatsApp</span>
    </button>
    <button class="act sh" onclick={() => { save(); onShare(text.trim()); }} title={text.trim() ? t(lang, 'shareWithNote') : t(lang, 'share')}>
      <span class="circle"><Icon name="share" size={24} /></span>
      <span class="al">{t(lang, 'share')}</span>
    </button>
    <button class="act cp" onclick={() => { save(); onCopy(text.trim()); }}>
      <span class="circle"><Icon name="copy" size={24} /></span>
      <span class="al">{t(lang, 'copy')}</span>
    </button>
  </div>
</section>

<style>
  .sec { margin: 0 0 18px; }
  .sec > .label { margin: 0 2px 8px; min-height: 28px; }
  .note { padding: 4px 4px 8px; }
  textarea {
    display: block;
    border: 0;
    background: transparent;
    resize: vertical;
    min-height: 140px;
    padding: 12px;
    font-size: calc(16px * var(--font-scale));
    line-height: 1.55;
  }
  textarea:focus { outline: none; }
  .note:focus-within { border-color: var(--accent); }
  .bar { display: flex; align-items: center; gap: 6px; padding: 0 8px 0 12px; }
  .hint { flex: 1; font-size: 12px; }
  .preview { position: relative; padding: 14px 16px 14px 22px; background: var(--accent-soft); border-radius: var(--r-card); font-size: 14px; line-height: 1.55; }
  .preview::before { content: ''; position: absolute; left: 9px; top: 14px; bottom: 14px; width: 3px; border-radius: 2px; background: var(--accent); opacity: 0.85; }
  .preview p { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
  .pv { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; line-clamp: 4; overflow: hidden; }
  .pr { margin-top: 2px !important; font-size: 13px; color: var(--fg-muted); }
  .pn:not(.only) { margin-top: 10px !important; padding-top: 10px; border-top: 1px dashed var(--line); }
  /* three equal outlined circles, each with its name under it */
  .share { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin: 16px 0 12px; }
  .act { display: flex; flex-direction: column; align-items: center; gap: 7px; }
  .circle { width: 54px; height: 54px; border-radius: 50%; display: grid; place-items: center; background: var(--bg-elev); color: var(--fg); border: 1.5px solid var(--line); box-shadow: var(--card-shadow); transition: transform 0.12s; }
  .act:active .circle { transform: scale(0.92); background: var(--accent-soft); }
  .al { font-size: 12px; color: var(--fg-muted); }
</style>
