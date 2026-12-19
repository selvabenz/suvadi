<script lang="ts">
  import type { ComponentProps } from 'svelte';
  import type { Lang } from '../types';
  import { t, type StringKey } from '../i18n';
  import GestureDemo from './GestureDemo.svelte';
  import { modal } from '../a11y';

  // The app tour: a card over the reader that shows one feature at a time, each
  // with its looping picture. It opens by itself the first time the app is
  // used, and from Settings. With `remind` it starts as the one later reminder:
  // a list of the features the reader has not used yet, which "Show me" turns
  // into a tour of just those.
  type Kind = ComponentProps<typeof GestureDemo>['kind'];

  let {
    lang,
    stops,
    remind = false,
    onClose,
  }: {
    lang: Lang;
    stops: Kind[];
    remind?: boolean;
    onClose: () => void;
  } = $props();

  const TEXT: Record<Kind, { title: StringKey; text: StringKey }> = {
    scroll: { title: 'tourScrollT', text: 'tourScroll' },
    swipe: { title: 'tourSwipeT', text: 'tourSwipe' },
    pills: { title: 'tourPillsT', text: 'tourPills' },
    double: { title: 'tourDoubleT', text: 'tourDouble' },
    long: { title: 'tourLongT', text: 'tourLong' },
    ai: { title: 'tourAiT', text: 'tourAi' },
    two: { title: 'tourTwoT', text: 'tourTwo' },
    nav: { title: 'tourNavT', text: 'tourNav' },
  };

  // svelte-ignore state_referenced_locally
  let listing = $state(remind);
  let i = $state(0);
  const stop = $derived(stops[i]);
  const last = $derived(i >= stops.length - 1);

  function next() {
    if (last) onClose();
    else i += 1;
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') onClose();
    else if (listing) return;
    else if (e.key === 'ArrowRight') next();
    else if (e.key === 'ArrowLeft' && i > 0) i -= 1;
  }
  function focus(node: HTMLElement) {
    node.focus({ preventScroll: true });
  }
</script>

<svelte:window onkeydown={onKey} />

<div class="tour" use:modal role="dialog" aria-modal="true" aria-label={t(lang, listing ? 'remindTitle' : 'tour')}>
  <div class="sheet" class:list={listing}>
    {#if listing}
      <h2>{t(lang, 'remindTitle')}</h2>
      <p class="sub">{t(lang, 'remindSub')}</p>
      <ul>
        {#each stops as k (k)}
          <li>
            <span class="small"><GestureDemo kind={k} /></span>
            <span class="rt"><b>{t(lang, TEXT[k].title)}</b><span>{t(lang, TEXT[k].text)}</span></span>
          </li>
        {/each}
      </ul>
      <div class="btns">
        <button class="skip" onclick={onClose}>{t(lang, 'remindOk')}</button>
        <button class="btn primary next" onclick={() => (listing = false)} use:focus>{t(lang, 'remindShow')}</button>
      </div>
    {:else}
      <div class="count" aria-hidden="true">{i + 1} / {stops.length}</div>
      <div class="stage">
        {#key stop}<span class="big"><GestureDemo kind={stop} /></span>{/key}
      </div>
      <div aria-live="polite">
        <h2>{t(lang, TEXT[stop].title)}</h2>
        <p class="text">{t(lang, TEXT[stop].text)}</p>
      </div>
      {#if stops.length > 1}
        <div class="dots" aria-hidden="true">{#each stops as k, n (k)}<i class:on={n === i}></i>{/each}</div>
      {/if}
      <div class="btns">
        {#if !last}<button class="skip" onclick={onClose}>{t(lang, 'tourSkip')}</button>{/if}
        <button class="btn primary next" onclick={next} use:focus>{t(lang, last ? 'tourStart' : 'tourNext')}</button>
      </div>
    {/if}
  </div>
</div>

<style>
  .tour { position: absolute; inset: 0; z-index: 60; background: rgba(0, 0, 0, 0.38); display: flex; align-items: flex-end; justify-content: center; padding: 10px 10px calc(10px + var(--safe-bottom)); animation: fade 0.2s; }
  .sheet { width: 100%; max-width: 440px; max-height: 100%; overflow-y: auto; background: var(--bg-elev); border-radius: 24px; padding: 18px 18px 16px; box-shadow: var(--shadow); text-align: center; animation: rise 0.25s; }
  .sheet.list { text-align: left; }
  .count { font-size: 12px; color: var(--fg-muted); letter-spacing: 0.04em; font-variant-numeric: tabular-nums; }
  .stage { height: 132px; display: grid; place-items: center; margin: 6px 0 4px; }
  .big { display: block; transform: scale(1.55); }
  h2 { margin: 6px 0; font-size: 19px; line-height: 1.3; }
  .text { margin: 0 auto; max-width: 300px; min-height: 4.5em; font-size: 14px; line-height: 1.5; color: var(--fg-muted); }
  .dots { display: flex; justify-content: center; gap: 6px; margin: 12px 0 14px; }
  .dots i { width: 6px; height: 6px; border-radius: 3px; background: var(--line); transition: width 0.2s, background 0.2s; }
  .dots i.on { width: 18px; background: var(--accent); }
  .btns { display: flex; align-items: center; gap: 10px; margin-top: 12px; }
  .skip { color: var(--fg-muted); font-size: 14px; padding: 10px 12px; }
  .next { flex: 1; min-height: 46px; font-size: 15px; font-weight: 600; }

  .sheet.list h2 { margin: 0 0 4px; font-size: 18px; }
  .sub { margin: 0 0 8px; font-size: 13px; color: var(--fg-muted); }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: 12px; padding: 8px 0; }
  li + li { border-top: 1px solid var(--line); }
  .small { display: block; flex: none; transform: scale(0.8); margin: -8px; }
  .rt { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .rt b { font-size: 14px; }
  .rt span { font-size: 13px; line-height: 1.4; color: var(--fg-muted); }

  @keyframes fade { from { opacity: 0; } }
  @keyframes rise { from { transform: translateY(24px); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) {
    .tour, .sheet { animation: none; }
  }
</style>
