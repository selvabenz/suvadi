<script lang="ts">
  import type { BookMeta, Lang, Ref, Verse, XrefTarget } from '../types';
  import { getVerse } from '../data';
  import { formatChapterRef, formatRef } from '../refs';
  import { t } from '../i18n';
  import Icon from './Icon.svelte';

  // A small card beside a footnote or cross-reference marker: the footnote
  // itself, or the verses the cross-reference points to.

  let {
    anchor,
    kind,
    index,
    verse,
    books,
    lang,
    textLang,
    translation,
    onClose,
    onNavigate,
    onMore,
  }: {
    /** the marker that was tapped */
    anchor: HTMLElement;
    kind: 'fn' | 'x';
    /** which footnote / cross-reference of the verse */
    index: number;
    verse: Verse;
    books: BookMeta[];
    lang: Lang;
    textLang: string;
    translation: string;
    onClose: () => void;
    onNavigate: (r: Ref) => void;
    /** open the study sheet on this kind of note */
    onMore: (kind: 'fn' | 'x') => void;
  } = $props();

  const fn = $derived(kind === 'fn' ? verse.footnotes?.[index] : undefined);
  const xref = $derived(kind === 'x' ? verse.xrefs?.[index] : undefined);
  const letter = $derived(String.fromCharCode(97 + (index % 26)));

  // The verses of each cross-reference target (a range shows up to MAX verses).
  const MAX = 6;
  type Loaded = { n: number; text: string }[] | 'failed' | null;
  let texts = $state<Loaded[]>([]);

  $effect(() => {
    const targets = xref?.targets ?? [];
    const id = translation;
    texts = targets.map(() => null);
    targets.forEach((tg, k) => {
      if (!tg.book || !tg.ch || tg.v === undefined) return;
      const last = tg.vEnd && (!tg.chEnd || tg.chEnd === tg.ch) ? tg.vEnd : tg.v;
      const nums: number[] = [];
      for (let v = tg.v; v <= last && nums.length < MAX; v++) nums.push(v);
      Promise.all(nums.map((v) => getVerse(id, { book: tg.book!, ch: tg.ch!, v })))
        .then((vs) => {
          const seen = new Set<string>();
          const out: { n: number; text: string }[] = [];
          for (const v of vs) {
            if (!v || seen.has(v.id)) continue; // a bridge covers several numbers
            seen.add(v.id);
            out.push({ n: v.n, text: v.text.replace(/\n/g, ' ') });
          }
          texts[k] = out.length ? out : 'failed';
        })
        .catch(() => (texts[k] = 'failed'));
    });
  });

  function label(x: XrefTarget): string {
    if (!x.book || !x.ch) return x.raw ?? '';
    if (x.v === undefined) return formatChapterRef(books, x.book, x.ch);
    return formatRef(books, { book: x.book, ch: x.ch, v: x.v }, x.vEnd, x.chEnd);
  }
  function go(x: XrefTarget) {
    if (!x.book || !x.ch) return;
    // read the props before closing: they come from the parent's open state
    const nav = onNavigate;
    onClose();
    nav({ book: x.book, ch: x.ch, v: x.v ?? 1 });
  }
  /** The target goes on past the verses shown (a long range, or into the next chapter). */
  function more(x: XrefTarget): boolean {
    if (x.chEnd && x.chEnd !== x.ch) return true;
    return !!x.vEnd && x.vEnd - x.v! + 1 > MAX;
  }

  // Place the card under the marker, or above it when there is more room there,
  // with a small arrow pointing at the marker.
  let card = $state<HTMLElement>();
  let pos = $state({ left: 0, top: 0, arrow: 0, above: false, ready: false });

  function place() {
    if (!card) return;
    // With Settings > Size of buttons and menus the page is zoomed: the marker's
    // box and the window are in screen pixels, the card's own size and place are not.
    const z = Number(getComputedStyle(document.documentElement).zoom) || 1;
    const r = anchor.getBoundingClientRect();
    const a = { left: r.left / z, top: r.top / z, bottom: r.bottom / z, width: r.width / z };
    const vw = window.innerWidth / z;
    const vh = window.innerHeight / z;
    const w = card.offsetWidth;
    const h = card.offsetHeight;
    const gap = 10;
    const cx = a.left + a.width / 2;
    const left = Math.min(Math.max(12, cx - w / 2), vw - w - 12);
    const below = vh - a.bottom;
    const above = below < h + gap + 12 && a.top > below;
    const top = above ? Math.max(12, a.top - gap - h) : Math.min(a.bottom + gap, vh - h - 12);
    pos = { left, top, arrow: Math.min(Math.max(18, cx - left), w - 18), above, ready: true };
  }

  $effect(() => {
    if (!card) return;
    place();
    const ro = new ResizeObserver(place);
    ro.observe(card);
    return () => ro.disconnect();
  });

  /** Render at the end of <body>, clear of any scrolling or transformed parent. */
  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return { destroy: () => node.remove() };
  }
  function focusFirst(node: HTMLElement) {
    node.focus({ preventScroll: true });
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      const back = anchor;
      onClose();
      back.focus({ preventScroll: true });
    }
  }
  // Scrolling the feed carries the marker away: close.
  function onScroll(e: Event) {
    if (card && e.target instanceof Node && card.contains(e.target)) return;
    onClose();
  }
</script>

<svelte:window onkeydown={onKey} onresize={place} onscrollcapture={onScroll} />

<div use:portal class="layer">
  <div class="backdrop" role="presentation" onclick={onClose}></div>
  <div
    bind:this={card}
    class="pop"
    class:above={pos.above}
    class:ready={pos.ready}
    style="left:{pos.left}px; top:{pos.top}px; --arrow:{pos.arrow}px"
    role="dialog"
    aria-label={kind === 'fn' ? t(lang, 'footnotes') : t(lang, 'irvXrefs')}
    tabindex="-1"
    use:focusFirst
  >
    <span class="arrow" aria-hidden="true"></span>
    <header>
      <Icon name={kind === 'fn' ? 'footnote' : 'link'} size={14} />
      <span class="title">{kind === 'fn' ? t(lang, 'footnotes') : t(lang, 'irvXrefs')}</span>
      <button class="x" onclick={onClose} aria-label={t(lang, 'close')} title={t(lang, 'close')}><Icon name="close" size={16} /></button>
    </header>

    <div class="content">
      {#if fn}
        <div class="fn" lang={textLang}>
          <span class="mk">{letter}</span>
          <p>{#if fn.quote}<b>{fn.quote}</b> — {/if}{fn.text}</p>
        </div>
      {:else if xref}
        <ul class="xl">
          {#each xref.targets as tg, k}
            <li>
              {#if tg.book && tg.ch}
                <button class="rref" onclick={() => go(tg)}>{label(tg)} <Icon name="chevron-right" size={12} /></button>
              {:else}
                <span class="rref plain">{tg.raw}</span>
              {/if}
              {#if tg.book && tg.ch && tg.v !== undefined}
                {@const got = texts[k]}
                {#if got === null || got === undefined}
                  <p class="vt muted">…</p>
                {:else if got === 'failed'}
                  <p class="vt muted">—</p>
                {:else}
                  <p class="vt" lang={textLang}>
                    {#each got as v, j}{#if got.length > 1}<sup>{v.n}</sup>{/if}{v.text}{#if j < got.length - 1}{' '}{/if}{/each}{#if more(tg)} …{/if}
                  </p>
                {/if}
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </div>

    <footer>
      <button class="study" onclick={() => { const go = onMore, k = kind; onClose(); go(k); }}>
        <Icon name="bulb" size={14} /><span>{t(lang, 'study')}</span>
      </button>
    </footer>
  </div>
</div>

<style>
  .layer { position: fixed; inset: 0; z-index: 45; pointer-events: none; }
  .backdrop { position: absolute; inset: 0; pointer-events: auto; }
  .pop {
    position: fixed;
    /* viewport units do not follow the page zoom (Settings > Size of buttons and menus) */
    width: min(340px, calc(100vw / var(--zoom, 1) - 24px));
    max-height: min(calc(56dvh / var(--zoom, 1)), 420px);
    display: flex;
    flex-direction: column;
    background: var(--bg-elev);
    color: var(--fg);
    border: 1px solid var(--line);
    border-radius: var(--r-card);
    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.18), 0 2px 8px rgba(0, 0, 0, 0.08);
    pointer-events: auto;
    opacity: 0;
    outline: none;
    text-align: left;
  }
  .pop.ready { opacity: 1; animation: pop-in 160ms ease-out; }
  .pop.above.ready { animation-name: pop-in-up; }
  @keyframes pop-in { from { opacity: 0; transform: translateY(-6px) scale(0.97); } to { opacity: 1; transform: none; } }
  @keyframes pop-in-up { from { opacity: 0; transform: translateY(6px) scale(0.97); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .pop.ready { animation: none; } }

  .arrow {
    position: absolute;
    left: calc(var(--arrow) - 7px);
    top: -7px;
    width: 14px; height: 14px;
    background: var(--bg-elev);
    border-left: 1px solid var(--line);
    border-top: 1px solid var(--line);
    transform: rotate(45deg);
    border-radius: 3px 0 0 0;
  }
  .pop.above .arrow { top: auto; bottom: -7px; transform: rotate(225deg); }

  header {
    position: relative;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 10px 8px 6px 14px;
    color: var(--fg-muted);
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.03em;
    text-transform: uppercase;
  }
  .title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .x { width: 28px; height: 28px; display: grid; place-items: center; border-radius: 999px; color: var(--fg-muted); }
  .x:active { background: var(--accent-soft); }

  .content { overflow-y: auto; padding: 2px 14px 10px; overscroll-behavior: contain; }

  .fn { display: flex; gap: 10px; align-items: flex-start; }
  .fn p { margin: 0; font-size: calc(14px * var(--font-scale)); line-height: 1.6; }
  .mk {
    flex: none;
    width: 20px; height: 20px;
    border-radius: 50%;
    background: var(--accent-soft);
    display: grid; place-items: center;
    font-size: 11px; font-weight: 700;
    color: var(--fg-muted);
    margin-top: 2px;
  }

  .xl { list-style: none; margin: 0; padding: 0; }
  .xl li { padding: 8px 0; }
  .xl li:first-child { padding-top: 2px; }
  .xl li + li { border-top: 1px solid var(--line); }
  .rref {
    display: inline-flex; align-items: center; gap: 2px;
    padding: 0;
    font-size: 13px; font-weight: 700;
    color: var(--accent);
  }
  .rref.plain { color: var(--fg); }
  .vt { margin: 3px 0 0; font-size: calc(14px * var(--font-scale)); line-height: 1.55; }
  .vt sup { font-size: 0.65em; font-weight: 700; color: var(--fg-muted); margin: 0 2px 0 1px; }

  footer { border-top: 1px solid var(--line); padding: 4px 8px; display: flex; justify-content: flex-end; }
  .study {
    display: inline-flex; align-items: center; gap: 6px;
    padding: 6px 10px;
    border-radius: 999px;
    font-size: 13px; font-weight: 600;
    color: var(--fg-muted);
  }
  .study:active { background: var(--accent-soft); }
</style>
