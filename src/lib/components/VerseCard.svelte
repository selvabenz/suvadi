<script module lang="ts">
  // The "press and hold, then circle" hint shows on the first few visits, and
  // not again once the reader has circled something.
  const HINT_KEY = 'suvadi:circle-hint';
  const HINT_VISITS = 4;
  function hintVisits(): number {
    try {
      const n = Number(localStorage.getItem(HINT_KEY)) || 0;
      localStorage.setItem(HINT_KEY, String(n + 1));
      return n;
    } catch {
      return HINT_VISITS;
    }
  }
  let circleHint = $state(hintVisits() < HINT_VISITS);
  function circleLearned() {
    circleHint = false;
    try {
      localStorage.setItem(HINT_KEY, String(HINT_VISITS));
    } catch { /* private mode */ }
  }
</script>

<script lang="ts">
  import type { BookMeta, Lang, Ref, Selection, StudySection, Verse } from '../types';
  import { layoutVerse, selectionText, splitWords } from '../layout';
  import { draw, tap } from '../gestures';
  import { classifySelection, inkPath, type Box, type Pt, type WordBox } from '../circle';
  import { fitWords } from '../fit';
  import { t } from '../i18n';
  import Icon from './Icon.svelte';
  import MarkerPopover from './MarkerPopover.svelte';
  import MicButton from './MicButton.svelte';
  import { matchSpoken } from '../speech';
  import { speaker } from '../speaker.svelte';

  let {
    verse,
    label,
    books,
    translation,
    lang,
    textLang,
    draft = false,
    redLetters,
    showHeadings,
    bookmarked,
    liked,
    hasNote,
    listenOn = false,
    speaking = false,
    onListen,
    onStudy,
    onBookmark,
    onLike,
    onNote,
    onShare,
    onExplain,
    onTv,
    onNavigate,
  }: {
    verse: Verse;
    label: string;
    books: BookMeta[];
    /** for the cross-reference popover's verse text */
    translation: string;
    lang: Lang;
    textLang: string;
    /** the book comes from an unreleased source (some ULT books) */
    draft?: boolean;
    redLetters: boolean;
    showHeadings: boolean;
    bookmarked: boolean;
    liked: boolean;
    hasNote: boolean;
    /** Show the Listen (read aloud) button. */
    listenOn?: boolean;
    /** This verse is being read aloud. */
    speaking?: boolean;
    onListen?: () => void;
    onStudy: (section?: StudySection) => void;
    onBookmark: () => void;
    onLike: () => void;
    onNote: () => void;
    onShare: () => void;
    /** Open the explain sheet for the circled words, or the whole verse; `question` is the reader's own spoken question. */
    onExplain: (sel: Selection | null, question?: string) => void;
    onTv: () => void;
    onNavigate: (r: Ref) => void;
  } = $props();

  const lines = $derived(layoutVerse(verse));

  // The study / bookmark / note / share icons are folded away by default:
  // the ⋯ button or a long press on the verse opens them.
  let open = $state(false);
  // Each like plays a heart animation; the counter re-keys the element.
  let burst = $state(0);

  function like() {
    if (!liked) burst++;
    onLike();
  }
  // Footnote / cross-reference markers are inline text (not buttons), so a
  // marker never wraps onto a line by itself, away from its word. Tapping one
  // shows the footnote, or the verses referred to, in a popover beside it.
  let pop = $state<{ anchor: HTMLElement; kind: 'fn' | 'x'; i: number } | null>(null);
  function showMarker(e: Event, kind: 'fn' | 'x', i: number) {
    e.stopPropagation();
    const anchor = e.currentTarget as HTMLElement;
    pop = pop && pop.anchor === anchor ? null : { anchor, kind, i };
  }
  function activate(e: KeyboardEvent, kind: 'fn' | 'x', i: number) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      showMarker(e, kind, i);
    }
  }
  function longPress() {
    if (selecting) return;
    open = true;
    if (navigator.vibrate) navigator.vibrate(12);
  }

  // Explain: two buttons under the verse. "Explain verse" opens the explanation
  // at once; "Explain word" turns the verse into tappable words, and the button
  // then explains the word or phrase that was tapped.
  let selecting = $state(false);
  let sel = $state<{ a: number; b: number } | null>(null);
  const wordLines = $derived(splitWords(lines));
  const selection = $derived(sel ? selectionText(verse.text, wordLines, sel.a, sel.b) : null);

  function toggleWord(w: number) {
    if (!sel) sel = { a: w, b: w };
    else if (w === sel.a - 1) sel = { a: w, b: sel.b };
    else if (w === sel.b + 1) sel = { a: sel.a, b: w };
    else if (w === sel.a && w === sel.b) sel = null;
    else if (w === sel.a) sel = { a: w + 1, b: sel.b };
    else if (w === sel.b) sel = { a: sel.a, b: w - 1 };
    else sel = { a: w, b: w };
  }
  function exitSelect() {
    selecting = false;
    sel = null;
  }
  function pickWord() {
    open = false;
    pop = null;
    selecting = true;
  }
  function explain() {
    const s = selection;
    exitSelect();
    onExplain(s);
  }
  // Dictation: ask a question about the verse aloud, or say the word to explain.
  let hearing = $state(false);
  let heard = $state('');
  function askSpoken(alts: string[]) {
    heard = '';
    exitSelect();
    onExplain(null, alts[0]);
  }
  function saidWord(alts: string[]) {
    heard = '';
    const words = wordLines.flatMap((l) => l.items).flatMap((it) => (it.t === 'word' ? [it] : []));
    const m = matchSpoken(alts, words.map((w) => w.s));
    if (m) sel = { a: words[m.a].w, b: words[m.b].w };
    else speaker.notify(t(lang, 'wordNotFound').replace('{x}', clip(alts[0])));
  }
  function clip(s: string, n = 28): string {
    return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
  }
  function onKey(e: KeyboardEvent) {
    if (e.key !== 'Escape') return;
    if (picked) undo();
    else if (selecting) exitSelect();
  }

  // Circle to explain: press and hold on the verse, then draw a loop round a
  // word, a phrase or the whole verse. The ink follows the finger, the words
  // inside are tinted as the loop grows, and lifting opens the same explanation
  // the buttons do. Everything is measured against .body, which scrolls with
  // the text, so a long verse scrolled part way still lines up.
  let bodyEl: HTMLElement | undefined = $state();
  let textEl: HTMLElement | undefined = $state();
  let refEl: HTMLElement | undefined = $state();
  let origin: Pt = { x: 0, y: 0 };
  let wordBoxes: WordBox[] = [];
  let refBox: Box | null = null;

  let armed = $state(false);            // draw mode is on (the hold was long enough)
  let ink = $state('');                 // the stroke, as an SVG path
  let tip = $state<Pt | null>(null);    // where the finger is
  let tint = $state<Box[]>([]);         // the words inside the loop so far
  let whole = $state(false);            // the loop takes in the whole verse
  // What was circled, shown for a moment (with Undo) before the explanation opens.
  let picked = $state<{ whole: boolean; a: number; b: number; boxes: Box[]; text: string } | null>(null);
  let pending: ReturnType<typeof setTimeout> | undefined;
  const PICK_MS = 900;

  /** Each word's boxes from the real text layout, numbered as splitWords numbers them. */
  function measure() {
    if (!bodyEl || !textEl) return;
    const o = bodyEl.getBoundingClientRect();
    origin = { x: o.left, y: o.top };
    const rel = (r: DOMRect): Box => ({ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height });
    const out: WordBox[] = [];
    const range = document.createRange();
    let w = -1;
    let inWord = false;
    textEl.querySelectorAll('.line').forEach((line, li) => {
      if (li > 0) inWord = false;
      line.querySelectorAll(':scope > .t').forEach((span) => {
        const node = span.firstChild;
        if (!(node instanceof Text)) return;
        let pos = 0;
        for (const piece of node.data.split(/(\s+)/)) {
          if (!piece) continue;
          if (/^\s+$/.test(piece)) {
            inWord = false;
          } else {
            if (!inWord) w++;
            inWord = true;
            range.setStart(node, pos);
            range.setEnd(node, pos + piece.length);
            const boxes = Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0).map(rel);
            const last = out[out.length - 1];
            if (last && last.index === w) last.boxes.push(...boxes);
            else out.push({ index: w, boxes });
          }
          pos += piece.length;
        }
      });
    });
    wordBoxes = out;
    refBox = refEl ? rel(refEl.getBoundingClientRect()) : null;
  }
  const local = (pts: Pt[]): Pt[] => pts.map((p) => ({ x: p.x - origin.x, y: p.y - origin.y }));
  const boxesOf = (a: number, b: number): Box[] => wordBoxes.filter((x) => x.index >= a && x.index <= b).flatMap((x) => x.boxes);

  function clearInk() {
    armed = false;
    ink = '';
    tip = null;
    tint = [];
    whole = false;
  }
  function drawStart() {
    open = false;
    pop = null;
    measure();
    armed = true;
    if (navigator.vibrate) navigator.vibrate(10);
  }
  function drawMove(pts: Pt[]) {
    const stroke = local(pts);
    ink = inkPath(stroke);
    tip = stroke[stroke.length - 1];
    const r = classifySelection(wordBoxes, stroke, refBox);
    whole = r.type === 'verse';
    tint = r.type === 'none' ? [] : boxesOf(r.startIndex, r.endIndex);
  }
  function drawEnd(pts: Pt[]) {
    const stroke = local(pts);
    const r = classifySelection(wordBoxes, stroke, refBox);
    armed = false;
    tip = null;
    tint = [];
    if (r.type === 'none') {
      clearInk();
      return;
    }
    ink = inkPath(stroke);
    const isWhole = r.type === 'verse';
    picked = {
      whole: isWhole,
      a: r.startIndex,
      b: r.endIndex,
      boxes: boxesOf(r.startIndex, r.endIndex),
      text: isWhole ? '' : (selectionText(verse.text, wordLines, r.startIndex, r.endIndex)?.text ?? ''),
    };
    pending = setTimeout(openPicked, PICK_MS);
  }
  function openPicked() {
    const p = picked;
    undo();
    if (!p) return;
    circleLearned();
    onExplain(p.whole ? null : selectionText(verse.text, wordLines, p.a, p.b));
  }
  function undo() {
    clearTimeout(pending);
    pending = undefined;
    picked = null;
    clearInk();
  }
  $effect(() => () => clearTimeout(pending));
  const drawHandlers = {
    enabled: () => !selecting && !picked,
    onArm: drawStart,
    onDraw: drawMove,
    onEnd: drawEnd,
    onCancel: clearInk,
    onHold: longPress,
  };
</script>

<svelte:window onkeydown={onKey} />

<div class="scroll" use:tap={{ onDoubleTap: like }} use:draw={drawHandlers}>
  <div class="body" bind:this={bodyEl}>
    {#if tint.length || picked}
      <div class="marks" aria-hidden="true">
        {#each picked ? picked.boxes : tint as b}
          <span class="mk" class:on={!!picked} style="left:{b.x - 3}px;top:{b.y - 1}px;width:{b.w + 6}px;height:{b.h + 2}px"></span>
        {/each}
      </div>
    {/if}
    {#if ink}
      <svg class="ink" class:fade={!!picked} aria-hidden="true">
        <path class="glow" d={ink} />
        <path class="main" d={ink} />
        {#if tip}<circle class="tip" cx={tip.x} cy={tip.y} r="19" />{/if}
      </svg>
    {/if}
    {#if showHeadings && verse.heading}
      <h3 class="heading" lang={textLang}>{verse.heading}</h3>
      {#if verse.parallel}<p class="parallel" lang={textLang}>{verse.parallel}</p>{/if}
    {/if}
    {#if verse.superscription}
      <p class="superscription" lang={textLang}>{verse.superscription}</p>
    {/if}
    {#if verse.lead}
      <p class="lead muted" lang={textLang}>{verse.lead}</p>
    {/if}

    <div class="text" class:red={redLetters} class:selecting lang={textLang} use:fitWords bind:this={textEl}>
      {#if selecting}
        {#each wordLines as line, li}
          <span class="line {line.style}" class:first={li === 0}>
            {#each line.items as it}
              {#if it.t === 'word'}
                <button
                  class="w"
                  class:wj={it.wj}
                  class:sel={!!sel && it.w >= sel.a && it.w <= sel.b}
                  onclick={() => toggleWord(it.w)}
                >{it.s}</button>
              {:else if it.t === 'space'}{it.s}
              {:else if it.t === 'fn'}<span class="marker">{String.fromCharCode(97 + (it.i % 26))}</span>
              {:else}<span class="marker">✱</span>{/if}
            {/each}
          </span>
        {/each}
      {:else}
      {#each lines as line, li}
        <span class="line {line.style}" class:first={li === 0}>
          {#each line.parts as part}
            {#if part.t === 'text'}
              <span class="t" class:wj={part.wj}>{part.s}</span>
            {:else if part.t === 'fn'}
              <span class="marker fn" class:on={pop?.kind === 'fn' && pop.i === part.i} role="button" tabindex="0" aria-haspopup="dialog" onclick={(e) => showMarker(e, 'fn', part.i)} onkeydown={(e) => activate(e, 'fn', part.i)} aria-label={t(lang, 'footnotes')}>{String.fromCharCode(97 + (part.i % 26))}</span>
            {:else}
              <span class="marker x" class:on={pop?.kind === 'x' && pop.i === part.i} role="button" tabindex="0" aria-haspopup="dialog" onclick={(e) => showMarker(e, 'x', part.i)} onkeydown={(e) => activate(e, 'x', part.i)} aria-label={t(lang, 'irvXrefs')}>✱</span>
            {/if}
          {/each}
        </span>
      {/each}
      {/if}
    </div>

    <p class="ref" bind:this={refEl}>{label}{#if draft} <span class="draft">{t(lang, 'draft')}</span>{/if}</p>
  </div>

  {#key burst}
    {#if burst}<div class="burst" aria-hidden="true"><Icon name="heart" size={110} filled /></div>{/if}
  {/key}
</div>

{#if armed}
  <div class="drawpill" role="status">{t(lang, whole ? 'drawingVerse' : 'drawing')}</div>
{/if}

<div class="actions">
  {#if picked}
    <!-- the hint keeps its line while the chip shows, so the verse does not jump -->
    {#if circleHint}<p class="hint" style="visibility: hidden" aria-hidden="true">{t(lang, 'circleHint')}</p>{/if}
    <div class="pickchip" role="status">
      <span class="spin" aria-hidden="true"></span>
      <span class="what">{picked.whole ? t(lang, 'explainingVerse') : t(lang, 'explainingWhat').replace('{x}', clip(picked.text))}</span>
      <button class="undo" onclick={undo}>{t(lang, 'undo')}</button>
    </div>
  {:else if selecting}
    <p class="hint" aria-live="polite">{hearing ? heard || t(lang, 'sayWord') : t(lang, 'selectHint')}</p>
    <div class="row">
      <button class="act primary go" onclick={explain} disabled={!selection}>
        <Icon name="word" size={16} />
        <span>{selection ? `${t(lang, 'explain')} “${clip(selection.text)}”` : t(lang, 'explainWord')}</span>
      </button>
      <MicButton speechLang={textLang} {lang} label="sayWord" size={16} cls="act x" bind:listening={hearing} onInterim={(s) => (heard = s)} onFinal={saidWord} />
      <button class="act x" onclick={exitSelect} aria-label={t(lang, 'exitSelect')} title={t(lang, 'exitSelect')}><Icon name="close" size={16} /></button>
    </div>
  {:else}
    {#if hearing}<p class="hint" aria-live="polite">{heard || t(lang, 'speakQuestion')}</p>{:else if circleHint}<p class="hint">{t(lang, 'circleHint')}</p>{/if}
    <div class="row">
      <button class="act primary verse" onclick={explain}><Icon name="sparkle" size={16} /><span>{t(lang, 'explainVerseShort')}</span></button>
      <button class="act word" onclick={pickWord}><Icon name="word" size={16} /><span>{t(lang, 'explainWord')}</span></button>
      <MicButton speechLang={textLang} {lang} label="askByVoice" size={16} cls="act x" bind:listening={hearing} onInterim={(s) => (heard = s)} onFinal={askSpoken} />
    </div>
  {/if}
</div>

<div class="rail">
  {#if open}
    <div class="menu">
      <button onclick={() => onStudy()} aria-label={t(lang, 'study')} title={t(lang, 'study')}><Icon name="bulb" /></button>
      <button class:set={bookmarked} onclick={onBookmark} aria-pressed={bookmarked} aria-label={t(lang, 'bookmark')} title={t(lang, 'bookmark')}><Icon name="bookmark" filled={bookmarked} /></button>
      <button class:set={hasNote} onclick={onNote} aria-label={t(lang, 'note')} title={t(lang, 'note')}><Icon name="note" filled={hasNote} /></button>
      <button onclick={onShare} aria-label={t(lang, 'share')} title={t(lang, 'share')}><Icon name="share" /></button>
      <button onclick={() => { open = false; onTv(); }} aria-label={t(lang, 'tvOpen')} title={t(lang, 'tvOpen')}><Icon name="tv" /></button>
    </div>
  {/if}
  {#if listenOn && onListen}
    <button class="hear" class:on={speaking} onclick={onListen} aria-pressed={speaking} aria-label={t(lang, speaking ? 'listenPause' : 'listen')} title={t(lang, speaking ? 'listenPause' : 'listen')}>
      <Icon name={speaking ? 'pause' : 'volume'} />
    </button>
  {/if}
  <button class="like" class:liked onclick={like} aria-pressed={liked} aria-label={t(lang, 'like')} title={t(lang, 'like')}>
    <Icon name="heart" filled={liked} />
  </button>
  <button class:on={open} onclick={() => (open = !open)} aria-expanded={open} aria-label={t(lang, 'more')} title={t(lang, 'more')}>
    <Icon name={open ? 'close' : 'more'} />
  </button>
</div>

{#if pop}
  <MarkerPopover
    anchor={pop.anchor}
    kind={pop.kind}
    index={pop.i}
    {verse}
    {books}
    {lang}
    {textLang}
    {translation}
    onClose={() => (pop = null)}
    {onNavigate}
    onMore={(k) => onStudy(k === 'fn' ? 'footnotes' : 'xrefs')}
  />
{/if}

<style>
  .scroll {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
    touch-action: pan-y;
    display: flex;
    flex-direction: column;
    /* A long press opens the reader's own menu, not the text-selection callout. */
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  /* margin: auto centres the verse vertically yet lets a long one scroll from its top. */
  .body { margin: auto 0; padding: 0 12px; position: relative; isolation: isolate; }

  /* Circle to explain: the ink over the text, the word tint under it. */
  .ink {
    --ink: #b86f00;
    --glow: rgba(255, 206, 84, 0.55);
    position: absolute;
    left: 0; top: 0;
    width: 100%; height: 100%;
    overflow: visible;
    pointer-events: none;
    z-index: 2;
    fill: none;
    stroke-linecap: round;
    stroke-linejoin: round;
    transition: opacity 200ms ease-out;
  }
  :global(:root[data-theme='dark']) .ink, :global(:root[data-theme='genz']) .ink, :global(:root[data-theme='contrast']) .ink { --ink: #ffc24a; --glow: rgba(255, 206, 84, 0.32); }
  @media (prefers-color-scheme: dark) {
    :global(:root[data-theme='system']) .ink { --ink: #ffc24a; --glow: rgba(255, 206, 84, 0.32); }
  }
  .ink.fade { opacity: 0; }
  .ink .glow { stroke: var(--glow); stroke-width: 12; }
  .ink .main { stroke: var(--ink); stroke-width: 4; }
  .ink .tip { fill: color-mix(in srgb, var(--ink) 16%, transparent); stroke: color-mix(in srgb, var(--ink) 50%, transparent); stroke-width: 2; }
  .marks { position: absolute; inset: 0; z-index: -1; pointer-events: none; }
  .mk { position: absolute; border-radius: 5px; background: rgba(255, 229, 138, 0.45); transition: background-color 200ms ease-out; }
  .mk.on { background: var(--mark); }
  .drawpill {
    position: absolute;
    top: calc(var(--top-h) + var(--safe-top) + 14px);
    left: 50%;
    transform: translateX(-50%);
    z-index: 4;
    padding: 7px 14px;
    border-radius: 999px;
    background: rgba(20, 20, 22, 0.88);
    color: #ffffff;
    /* the app's reading fonts have no middle dot */
    font-family: system-ui, sans-serif;
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
    pointer-events: none;
  }
  .pickchip {
    max-width: 340px;
    margin: 0 auto;
    height: 40px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 5px 0 14px;
    border-radius: 999px;
    background: var(--bg-elev);
    box-shadow: var(--pill-shadow);
    font-size: 13px;
    font-weight: 600;
  }
  .pickchip .what { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pickchip .undo { height: 30px; padding: 0 12px; border-radius: 999px; font-size: 13px; background: var(--accent-soft); color: var(--fg); font-weight: 600; }
  .spin { width: 16px; height: 16px; flex: none; border-radius: 50%; border: 2px solid var(--line); border-top-color: var(--fg); animation: spin 0.8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) {
    .ink, .mk { transition: none; }
    .ink.fade { display: none; }
    .spin { animation: none; }
  }
  .heading {
    font-size: calc(16px * var(--font-scale));
    color: var(--fg-muted);
    font-weight: 600;
    margin: 0 0 6px;
  }
  .parallel { margin: 0 0 14px; font-size: calc(13px * var(--font-scale)); color: var(--fg-muted); }
  .superscription { margin: 0 0 12px; font-style: italic; font-size: calc(15px * var(--font-scale)); color: var(--fg-muted); }
  .lead { margin: 0 0 8px; font-size: calc(15px * var(--font-scale)); }
  .heading, .parallel, .superscription, .lead, .text, .ref { text-align: var(--align, center); }
  .text {
    /* --fit < 1 only for a verse whose longest word is wider than the column (fit.ts) */
    font-size: calc(23px * var(--font-scale) * var(--fit, 1));
    line-height: var(--line-height, 1.45);
    color: var(--fg);
    /* never break inside a word */
    word-break: keep-all;
    overflow-wrap: normal;
    hyphens: manual;
  }
  .ref {
    margin: 22px 0 0;
    font-size: 15px;
    letter-spacing: 0.02em;
    color: var(--fg-muted);
  }
  .draft { font-size: 11px; padding: 1px 7px; border-radius: 999px; background: var(--accent-soft); vertical-align: middle; }
  .line { display: block; }
  .line.q2 { padding-left: 1.5em; }
  .line.q3 { padding-left: 3em; }
  .line.qr { text-align: right; }
  .line.m, .line.p, .line.pi { display: inline; }
  .line.q, .line.q2, .line.q3, .line.qr { display: block; }
  .text.red .wj { color: var(--wj); }
  .marker {
    cursor: pointer;
    font-size: 0.5em;
    vertical-align: super;
    color: var(--fg-muted);
    font-weight: 700;
    padding: 0 3px;
    line-height: 1;
    border-radius: 4px;
    transition: background-color 120ms, color 120ms;
  }
  .marker.on { background: var(--accent-soft); color: var(--fg); }

  .rail {
    position: absolute;
    right: 8px;
    bottom: calc(var(--nav-h) + var(--safe-bottom) + 62px);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    z-index: 2;
  }
  .menu { display: flex; flex-direction: column; gap: 6px; animation: rise 160ms ease-out; }
  .rail button {
    width: 44px; height: 44px;
    display: flex; align-items: center; justify-content: center;
    border-radius: 999px;
    color: var(--fg);
  }
  .rail button:active, .rail button.on { background: var(--accent-soft); }
  .rail button.set { color: var(--accent); }
  .rail .like.liked { color: var(--heart); }

  /* Word buttons in select mode look like the text they are. */
  .text.selecting { -webkit-user-select: none; user-select: none; }
  .w {
    display: inline;
    padding: 0 1px;
    margin: 0;
    border-radius: 5px;
    font: inherit;
    color: inherit;
    line-height: inherit;
    text-align: inherit;
    box-decoration-break: clone;
    -webkit-box-decoration-break: clone;
  }
  .text.red .w.wj { color: var(--wj); }
  .w.sel { background: var(--mark); box-shadow: 0 0 0 2px var(--mark); }
  /* The two Explain buttons, under the verse and above the menu bar. */
  .actions { flex: none; padding: 8px 0 4px; }
  .actions .row { display: flex; justify-content: center; gap: 8px; }
  /* Size of buttons and menus at 130% or more: the buttons keep their words and wrap onto a second line */
  :global(:root[data-big]) .actions .row { flex-wrap: wrap; row-gap: 14px; padding-right: 44px; }
  :global(:root[data-big]) .actions .act { flex: none; max-width: 100%; }
  /* Small pills; the ::before gives each a finger-sized target all the same. */
  .act, .actions :global(.mic.act) {
    position: relative;
    min-width: 0;
    height: 34px;
    padding: 0 14px 0 11px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    border-radius: 999px;
    background: var(--bg-elev);
    color: var(--fg);
    box-shadow: var(--pill-shadow);
    font-size: 13px;
    font-weight: 600;
    transition: transform 120ms ease-out;
  }
  .act::before, .actions :global(.mic.act)::before { content: ''; position: absolute; inset: -6px -2px; }
  .act:active { transform: scale(0.95); }
  .act span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .act.primary { background: var(--accent); color: var(--accent-fg); }
  .act:disabled { opacity: 0.45; }
  .act.x, .actions :global(.act.x) { width: 34px; padding: 0; }
  @media (prefers-reduced-motion: reduce) { .act { transition: none; } }
  .hint { text-align: center; font-size: 13px; color: var(--fg-muted); margin: 0 0 8px; }

  .burst {
    position: absolute;
    left: 50%; top: 50%;
    color: var(--heart);
    pointer-events: none;
    filter: drop-shadow(0 6px 16px rgba(0, 0, 0, 0.18));
    animation: pop 900ms ease-out forwards;
  }
  @keyframes pop {
    0% { transform: translate(-50%, -50%) scale(0.2); opacity: 0; }
    20% { transform: translate(-50%, -50%) scale(1.15); opacity: 1; }
    45% { transform: translate(-50%, -50%) scale(1); opacity: 1; }
    100% { transform: translate(-50%, -70%) scale(0.9); opacity: 0; }
  }
  @keyframes rise {
    from { opacity: 0; transform: translateY(8px); }
    to { opacity: 1; transform: none; }
  }
  @media (prefers-reduced-motion: reduce) {
    .burst, .menu { animation: none; }
  }
</style>
