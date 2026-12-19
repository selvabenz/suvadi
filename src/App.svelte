<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { Book, Manifest, Ref, Selection, StudySection, TranslationInfo, Verse } from './lib/types';
  import { DEFAULT_TRANSLATION, getVerse, loadBook, loadBookIndex, loadManifest, loadNotes, loadTranslations, loadWords, setHelpsLang } from './lib/data';
  import { versesOf } from './lib/study';
  import type { BookIndex } from './lib/booknames';
  import { formatRef, nextChapter, prevChapter, refKey } from './lib/refs';
  import { ask, AiError, inLanguage } from './lib/ai';
  import { t } from './lib/i18n';
  import { ESV_ID, EsvError, esvKey, setEsvKey } from './lib/esv';
  import Icon from './lib/components/Icon.svelte';
  import { app, TOUR_STOPS, type TourStop } from './lib/state.svelte';
  import Tour from './lib/components/Tour.svelte';
  import Feed from './lib/components/Feed.svelte';
  import Picker from './lib/components/Picker.svelte';
  import StudyPage from './lib/components/StudyPage.svelte';
  import TvMode from './lib/components/TvMode.svelte';
  import TvSheet from './lib/components/TvSheet.svelte';
  import TranslationSheet from './lib/components/TranslationSheet.svelte';
  import { appBase, parseAppUrl, receiverUrl, tvUrl } from './lib/url';
  import { isReceiver, presentAvailable, presentSupported, sendRef, startPresenting, stopPresenting, type PresentConn, type TvMessage } from './lib/present';
  import { copyText } from './lib/clipboard';
  import PlanView from './lib/components/PlanView.svelte';
  import SavedView from './lib/components/SavedView.svelte';
  import SearchView from './lib/components/SearchView.svelte';
  import SettingsView from './lib/components/SettingsView.svelte';
  import ListenBar from './lib/components/ListenBar.svelte';
  import { speaker } from './lib/speaker.svelte';
  import { findVerse, nextVerseRef, prevVerseRef, verseSpeech } from './lib/speech';

  type View = 'read' | 'plan' | 'saved' | 'search' | 'settings' | 'tv';
  // The bottom bar is icons only; the names are the accessible labels and tooltips.
  const NAV = [
    { view: 'read', icon: 'book', label: 'navRead' },
    { view: 'plan', icon: 'calendar', label: 'navPlan' },
    { view: 'saved', icon: 'bookmark', label: 'navSaved' },
    { view: 'search', icon: 'search', label: 'navSearch' },
    { view: 'settings', icon: 'settings', label: 'navSettings' },
  ] as const;

  let translations = $state<TranslationInfo[]>([]);
  let manifest = $state<Manifest | null>(null);
  // Notes and key terms come in the language of the open Bible, where they exist (else English).
  $effect.pre(() => setHelpsLang(app.settings.helpsEnglish ? 'en' : manifest?.lang ?? 'en'));
  let loadError = $state(false);
  let view = $state<View>('read');
  let book = $state<Book | null>(null);
  let target = $state<Ref | null>(null);
  let current = $state<Ref>(app.place);
  let picker = $state(false);
  let study = $state<{ r: Ref; v: Verse; section?: StudySection; focus?: Selection | null; question?: string } | null>(null);
  let toast = $state('');
  let bookIndex = $state<BookIndex | null>(null);
  // TV
  let tvSheet = $state(false);
  let trSheet = $state(false);
  let canPresent = $state(false);
  let presentConn = $state<PresentConn | null>(null);
  let tvReceiver = $state(false);
  let tvFromTap = $state(false);
  let lastView: View = 'read';
  let pushedTv = false; // the app added the #tv history entry (so Back can remove it)
  let offlineReady = $state(false);
  // The app tour: all its stops on first use (and from Settings), or, once, a
  // reminder of the features the reader has not used yet.
  type TourKind = 'scroll' | TourStop;
  const TOUR_ALL: TourKind[] = ['scroll', ...TOUR_STOPS];
  let tour = $state<{ stops: TourKind[]; remind: boolean } | null>(null);
  let loadedFor = DEFAULT_TRANSLATION;   // the translation `manifest` was loaded for

  const lang = $derived(app.settings.lang);
  const translation = $derived(app.settings.translation);
  const books = $derived(manifest?.books ?? []);
  const meta = $derived(book ? books.find((b) => b.code === book!.code) ?? null : null);
  const currentLabel = $derived(books.length ? formatRef(books, current) : '');

  $effect(() => {
    document.documentElement.dataset.theme = app.settings.theme;
    document.documentElement.style.setProperty('--font-scale', String(app.settings.fontScale));
    document.documentElement.style.setProperty('--align', app.settings.textAlign);
    document.documentElement.style.setProperty('--line-height', String(app.settings.lineHeight));
    document.documentElement.dataset.font = app.settings.font;
    // low vision: everything larger (buttons, menus, pages), and heavier letters
    const zoom = app.settings.uiScale > 1 ? app.settings.uiScale : 1;
    document.documentElement.style.setProperty('zoom', zoom > 1 ? String(zoom) : '');
    document.documentElement.style.setProperty('--zoom', String(zoom));
    if (zoom >= 1.3) document.documentElement.dataset.big = '1';
    else delete document.documentElement.dataset.big;
    if (app.settings.boldText) document.documentElement.dataset.bold = '1';
    else delete document.documentElement.dataset.bold;
    document.documentElement.lang = lang;
  });

  $effect(() => setEsvKey(app.settings.esvKey));

  /** The message for a failed load: the ESV has its own reasons (key, rate limit). */
  function failMessage(e: unknown): string {
    if (e instanceof EsvError) {
      if (e.kind === 'nokey') return t(lang, 'esvNeedsKey');
      if (e.kind === 'auth') return t(lang, 'esvBadKey');
      if (e.kind === 'limit') return t(lang, 'esvLimit');
    }
    return t(lang, 'loadFailed');
  }

  async function start() {
    loadError = false;
    // ?ref=JHN.3.16&t=ta-irv (deep link), ?tv=1 (TV mode), ?tv=1&receiver=1 (presented page)
    const u = parseAppUrl(location.search, location.hash);
    try {
      translations = await loadTranslations();
      if (u.translation && translations.some((x) => x.id === u.translation)) app.update('translation', u.translation);
      // A translation that was removed from the build falls back to the default.
      if (!translations.some((x) => x.id === translation) && translations.length) {
        app.update('translation', translations.some((x) => x.id === DEFAULT_TRANSLATION) ? DEFAULT_TRANSLATION : translations[0].id);
      }
      // The ESV needs an API key; without one, open the bundled text instead.
      setEsvKey(app.settings.esvKey);
      if (app.settings.translation === ESV_ID && !esvKey()) app.update('translation', DEFAULT_TRANSLATION);
      loadedFor = app.settings.translation;
      manifest = await loadManifest(loadedFor);
      loadBookIndex(manifest).then((i) => (bookIndex = i)).catch(() => {});
      await navigate(u.ref ?? app.place, !!u.ref);
      if (u.tv) {
        tvReceiver = u.receiver || isReceiver();
        tvFromTap = false;
        lastView = 'read';
        view = 'tv';
      }
      if (view !== 'tv') {
        if (!app.tour.seen) tour = { stops: TOUR_ALL, remind: false };
        else {
          const unused = app.takeReminder();
          if (unused.length) tour = { stops: unused, remind: true };
        }
      }
      // a refresh should reopen the reader, not replay the link
      if (location.search) history.replaceState(null, '', location.pathname + (view === 'tv' ? '#tv' : ''));
    } catch {
      loadError = true;
    }
  }

  onMount(async () => {
    await start();
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then(() => (offlineReady = true)).catch(() => {});
    }
  });

  // Switching translation in Settings: reload the manifest and the open book,
  // and stay on the same verse (verse references are shared across translations).
  $effect(() => {
    const id = translation;
    if (!manifest || id === loadedFor) return;
    const previous = loadedFor;
    loadedFor = id;
    untrack(stopListening);
    const place = current;
    loadManifest(id)
      .then(async (m) => {
        const oldManifest = manifest;
        const oldBook = book;
        manifest = m;
        book = null;
        // Reopen the same verse in the new translation without leaving the
        // current tab (the reader is on Settings when this happens). If the
        // text cannot be loaded (an ESV key problem), go back to the previous one.
        if (!(await open(place))) {
          manifest = oldManifest;
          book = oldBook;
          loadedFor = previous;
          app.update('translation', previous);
        }
      })
      .catch(() => showToast(t(lang, 'loadFailed')));
  });

  /** Load the book for `ref` (in the chosen translation) and point the feed at it. */
  async function open(ref: Ref): Promise<boolean> {
    const have = book && book.code === ref.book && (!book.partial || book.chapters.some((c) => c.n === ref.ch));
    if (!have) {
      try {
        book = await loadBook(app.settings.translation, ref.book, ref.ch);
      } catch (e) {
        showToast(failMessage(e));
        return false;
      }
    }
    target = { ...ref };
    return true;
  }

  async function navigate(ref: Ref, record = true) {
    view = 'read';
    if (!(await open(ref))) return;
    if (record) app.pushHistory(ref);
  }

  let placeTimer: ReturnType<typeof setTimeout> | undefined;
  function onCurrent(r: Ref) {
    current = r;
    // the reader moved to another verse while listening: read from there
    if (listening === 'playing' && spokenKey(r) !== speakingKey) speakFrom(r);
    clearTimeout(placeTimer);
    placeTimer = setTimeout(() => app.setPlace(r), 400);
  }

  function step(dir: 1 | -1) {
    app.used('swipe');
    const next = dir === 1 ? nextChapter(books, current.book, current.ch) : prevChapter(books, current.book, current.ch);
    if (next) navigate({ book: next.book, ch: next.ch, v: 1 });
  }

  // Desktop: the arrow keys change chapter like a swipe.
  function onKey(e: KeyboardEvent) {
    if (view !== 'read' || picker || study || tvSheet || trSheet || tour) return;
    if ((e.target as HTMLElement).closest('input, textarea')) return;
    if (e.key === ' ' && listenOn && !(e.target as HTMLElement).closest('button, a, select, [role=button], [role=tab]')) {
      e.preventDefault();
      toggleListen();
      return;
    }
    if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === 'ArrowUp' || e.key === 'PageUp') {
      // the next / previous verse without a swipe
      e.preventDefault();
      listenStep(e.key === 'ArrowDown' || e.key === 'PageDown' ? 1 : -1);
    }
  }

  /** The Bible menu (top-left pill). */
  function pickTranslation(id: string) {
    trSheet = false;
    if (id !== translation) app.update('translation', id);
  }
  /** The pill's label: the abbreviation, or the full name when several share it (four "IRV"s). */
  /**
   * The Bible pill shows only the language ("தமிழ்", "हिन्दी"); when two
   * translations share a language (ULT and ESV are both English) it shows the
   * abbreviation instead.
   */
  const pillLabel = $derived.by(() => {
    if (!manifest) return '';
    const sameLang = translations.filter((x) => x.lang === manifest!.lang).length > 1;
    const langName = manifest.name.replace(manifest.abbr, '').trim();
    return sameLang || !langName ? manifest.abbr : langName;
  });

  /** The book pill shows the book's abbreviation (\toc3) to save space; the full name is its label. */
  const chapterLabel = $derived.by(() => {
    const b = books.find((x) => x.code === current.book);
    return b ? b.abbr || b.name : '';
  });

  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  function showToast(msg: string) {
    toast = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast = ''), 2600);
  }

  /** The verse, its reference and, when given, the reader's own note under it. */
  function shareText(r: Ref, v: Verse, note = ''): string {
    const label = formatRef(books, { book: r.book, ch: r.ch, v: v.n }, v.end);
    const base = `${v.text}\n— ${label} (${manifest?.abbr ?? ''})`.replace(' ()', '');
    return note.trim() ? `${base}\n\n${note.trim()}` : base;
  }

  async function share(r: Ref, v: Verse, note = '') {
    const text = shareText(r, v, note);
    try {
      if (navigator.share) {
        await navigator.share({ text });
        return;
      }
    } catch {
      /* user cancelled the share sheet */
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast(t(lang, 'copied'));
    } catch {
      showToast(text.slice(0, 60));
    }
  }

  /** Two-finger tap on the feed: the verse on screen goes to WhatsApp (app or web). */
  function whatsapp() {
    app.used('two');
    const ch = book?.chapters.find((c) => c.n === current.ch);
    const v = ch?.verses.find((x) => x.n === current.v) ?? ch?.verses.find((x) => x.n <= current.v && (x.end ?? x.n) >= current.v);
    if (!v) return;
    whatsappText(shareText({ book: current.book, ch: current.ch, v: v.n }, v));
  }

  function whatsappText(text: string) {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    showToast(t(lang, 'whatsapp'));
  }

  // ---- Listen (read aloud) ---------------------------------------------
  // The verse on screen is spoken with the device's own voice; when it ends
  // the feed moves to the next verse and that one is spoken, and so on to the
  // end of the chapter or book. Pause stops at the verse; Play starts it again.
  speaker.notify = showToast;
  let listening = $state<'off' | 'playing' | 'paused'>('off');
  let speakingKey = '';   // the verse being spoken (or about to be)
  let saidChapter = '';   // the chapter whose name was last spoken
  const listenOn = $derived(app.settings.listen && speaker.canSpeak);

  /** The key of the verse record a reference falls in (a bridge is one record). */
  function spokenKey(r: Ref): string {
    const v = book && book.code === r.book ? findVerse(book, r) : undefined;
    return refKey({ book: r.book, ch: r.ch, v: v?.n ?? r.v });
  }
  function speakFrom(r: Ref) {
    const ch = book && book.code === r.book ? book.chapters.find((c) => c.n === r.ch) : undefined;
    const v = (book && ch && findVerse(book, r)) || ch?.verses[0];
    if (!manifest || !v) {
      stopListening();
      return;
    }
    const at: Ref = { book: r.book, ch: r.ch, v: v.n };
    listening = 'playing';
    speakingKey = refKey(at);
    const chKey = `${r.book}.${r.ch}`;
    const chapterLabel = chKey === saidChapter ? undefined : `${books.find((b) => b.code === r.book)?.name ?? ''} ${r.ch}`;
    saidChapter = chKey;
    speaker.say('reader', verseSpeech(v, { heading: app.settings.showHeadings, chapterLabel, number: app.settings.listenRefs }), {
      lang: manifest.lang,
      voices: app.settings.listenVoices,
      rate: app.settings.listenRate,
      onDone: () => advance(at),
      onError: () => {
        listening = 'paused';
        showToast(t(lang, 'listenFailed'));
      },
    });
  }
  /** The verse was read to its end: on to the next, or stop where the reader asked. */
  async function advance(from: Ref) {
    if (listening !== 'playing' || !book) return;
    let next = nextVerseRef(book, from);
    const byChapter = app.settings.listenUntil === 'chapter';
    if (next && next.ch !== from.ch && byChapter) next = null;
    if (!next && !byChapter) {
      // a book that is loaded one chapter at a time (online) goes on into its next chapter
      const nc = nextChapter(books, from.book, from.ch);
      if (nc && nc.book === from.book) next = { book: nc.book, ch: nc.ch, v: 1 };
    }
    if (!next) {
      listening = 'paused';
      showToast(t(lang, 'listenEnd'));
      return;
    }
    speakingKey = refKey(next);
    if (!(await open(next))) {
      listening = 'paused';
      return;
    }
    if (listening === 'playing') speakFrom(next);
  }
  function toggleListen() {
    if (listening === 'playing') {
      listening = 'paused';
      speaker.stop();
      return;
    }
    if (listening === 'off') saidChapter = '';
    speakFrom(current);
  }
  function stopListening() {
    if (listening === 'off') return;
    if (speaker.activeId === 'reader') speaker.stop();
    listening = 'off';
  }
  /** The next or previous verse: the player's buttons, and the up / down arrow keys. */
  function listenStep(dir: 1 | -1) {
    if (!book) return;
    const to = (dir === 1 ? nextVerseRef : prevVerseRef)(book, current);
    if (!to) {
      step(dir);
      return;
    }
    if (listening === 'playing') {
      speakingKey = refKey(to);
      speakFrom(to);
    }
    target = { ...to };
  }
  function listenRate(rate: number) {
    app.update('listenRate', rate);
    if (listening === 'playing') speakFrom(current);
  }
  // Reading stops when the reader leaves the verse feed, and waits while a sheet is open over it.
  $effect(() => {
    const away = view !== 'read' || !!study;
    const covered = picker || trSheet || tvSheet || !!tour;
    untrack(() => {
      if (away || !listenOn) stopListening();
      else if (covered && listening === 'playing') {
        listening = 'paused';
        speaker.stop();
      }
    });
  });
  // the screen stays on while a chapter is being read
  $effect(() => {
    if (listening !== 'playing') return;
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    navigator.wakeLock?.request('screen').then((l) => {
      if (gone) l.release().catch(() => {});
      else lock = l;
    }).catch(() => {});
    return () => {
      gone = true;
      lock?.release().catch(() => {});
    };
  });
  function onPageHide() {
    if (listening === 'playing') listening = 'paused';
    speaker.stop();
  }

  // ---- TV ---------------------------------------------------------------
  /** TV mode moves through verses without leaving the view (navigate() would). */
  async function tvGo(r: Ref) {
    if (await open(r)) onCurrent(r);
  }
  function enterTv(fromTap: boolean) {
    tvSheet = false;
    if (view !== 'tv') lastView = view;
    tvFromTap = fromTap;
    tvReceiver = false;
    view = 'tv';
    if (location.hash !== '#tv') {
      history.pushState({ tv: 1 }, '', '#tv');
      pushedTv = true;
    }
  }
  function exitTv() {
    if (view !== 'tv') return;
    view = lastView === 'tv' ? 'read' : lastView;
    if (location.hash === '#tv') {
      // opened from a link, there is no app entry to go back to: just drop the hash
      if (pushedTv) history.back();
      else history.replaceState(null, '', location.pathname);
    }
    pushedTv = false;
    if (view === 'read') target = { ...current };
  }
  function onPop() {
    // the phone's or TV remote's Back button leaves TV mode
    if (view === 'tv' && location.hash !== '#tv' && !tvReceiver) {
      pushedTv = false;
      view = lastView === 'tv' ? 'read' : lastView;
      if (view === 'read') target = { ...current };
    }
  }
  /** On the TV: the presenting browser moved to another verse or translation. */
  function onRemote(m: TvMessage) {
    if (m.translation !== translation && translations.some((x) => x.id === m.translation)) {
      current = m.ref;
      app.update('translation', m.translation);
    } else tvGo(m.ref);
  }
  async function openTvSheet() {
    tvSheet = true;
    canPresent = presentSupported() && (await presentAvailable(receiverUrl(appBase())));
  }
  function present() {
    // must stay the direct result of the click: the browser shows its display picker
    startPresenting(receiverUrl(appBase()))
      .then((c) => {
        presentConn = c;
        c.onconnect = () => sendRef(c, current, translation);
        c.onclose = () => (presentConn = null);
        c.onterminate = () => (presentConn = null);
        sendRef(c, current, translation);
        tvSheet = false;
      })
      .catch(() => showToast(t(lang, 'tvPresentFailed')));
  }
  function stopPresent() {
    stopPresenting(presentConn);
    presentConn = null;
  }
  // the TV follows the reader: every verse or translation change is sent
  $effect(() => {
    const c = presentConn;
    const r = current;
    const tr = translation;
    if (c) sendRef(c, r, tr);
  });
  async function copyTvLink(url: string) {
    showToast(t(lang, (await copyText(url)) ? 'copied' : 'copyFailed'));
  }

  /** Saved > note: open the study sheet on the Notes tab for that verse. */
  function editNote(r: Ref) {
    const stub: Verse = { n: r.v, id: String(r.v), text: '' };
    getVerse(translation, r)
      .then((v) => (study = { r, v: v ?? stub, section: 'notes' }))
      .catch(() => (study = { r, v: stub, section: 'notes' }));
  }

  /** Explain: send the question and what the sheet knows to the reader's AI service. */
  /** The verse's Translation Notes and original words, as plain text for the AI service. */
  async function aiContext(r: Ref, v: Verse): Promise<{ notes: string[]; words: string[] }> {
    const keys = versesOf(v).map(String);
    const [n, w] = await Promise.all([
      loadNotes(r.book, r.ch).catch(() => ({}) as Awaited<ReturnType<typeof loadNotes>>),
      loadWords(r.book, r.ch).catch(() => ({}) as Awaited<ReturnType<typeof loadWords>>),
    ]);
    const plain = (md: string) => md.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_#]/g, '').trim();
    return {
      notes: keys.flatMap((k) => n[k] ?? []).slice(0, 12).map((x) => plain(x.note)),
      words: keys.flatMap((k) => w[k] ?? []).map(([surface, , gloss, strong]) => `${surface} (${strong}): ${gloss}`),
    };
  }

  /** The reader's AI service, else the local BT Servant proxy (development) or the site's BT Servant worker. */
  const aiEndpoint = $derived(app.settings.aiEndpoint.trim() || __DEV_AI_ENDPOINT__ || (import.meta.env.VITE_AI_ENDPOINT ?? '').trim());

  async function askAi(message: string, r: Ref, v: Verse, sel: Selection | null): Promise<string> {
    try {
      const ctx = await aiContext(r, v);
      return await ask(aiEndpoint, app.settings.aiKey, {
        // answers come in the language of the Bible being read (Tamil for the Tamil IRV, Hindi for the Hindi IRV, ...)
        message: inLanguage(message, manifest?.lang ?? lang),
        verse: { ref: formatRef(books, { book: r.book, ch: r.ch, v: v.n }, v.end), text: v.text, translation: manifest?.abbr ?? '' },
        context: { selection: sel?.text, ...ctx },
      }, 90000);
    } catch (e) {
      const kind = e instanceof AiError ? e.kind : 'network';
      throw new Error(t(lang, kind === 'noendpoint' ? 'aiNotSet' : kind === 'auth' ? 'aiKeyRejected' : kind === 'bad' ? 'aiBadReply' : 'aiFailed'));
    }
  }

  function closeTour() {
    app.tourSeen();
    tour = null;
  }
  function replayTour() {
    view = 'read';
    tour = { stops: TOUR_ALL, remind: false };
  }
  /** The bottom bar: Plan, Saved and Search are a tour stop. */
  function go(v: View) {
    if (v === 'plan' || v === 'saved' || v === 'search') app.used('nav');
    view = v;
  }

  function retry() {
    start();
  }
</script>

<svelte:window onkeydown={onKey} onpopstate={onPop} onpagehide={onPageHide} />

<div class="shell">
  {#if loadError}
    <div class="center">
      <p>{t(lang, 'loadFailed')}</p>
      <button class="btn primary" onclick={retry}>{t(lang, 'retry')}</button>
    </div>
  {:else if !manifest || !book || !meta}
    <div class="center muted">{t(lang, 'loading')}</div>
  {:else}
    <!-- The reader stays mounted behind the other tabs, so the Read tab comes back instantly at the same verse. -->
    <div class="reader" class:off={view !== 'read'} class:listening={listening !== 'off'} inert={view !== 'read'}>
        <Feed
          {book}
          {meta}
          {books}
          {translation}
          {target}
          {lang}
          textLang={manifest.lang}
          redLetters={app.settings.redLetters}
          showRef={app.settings.showRef}
          showHeadings={app.settings.showHeadings}
          isBookmarked={(r) => app.isBookmarked(r)}
          isLiked={(r) => app.isLiked(r)}
          hasNote={(r) => !!app.notes[`${r.book}.${r.ch}.${r.v}`]}
          {listenOn}
          speaking={listening === 'playing'}
          onListen={toggleListen}
          {onCurrent}
          onNavigate={navigate}
          onStep={step}
          onWhatsApp={whatsapp}
          onStudy={(r, v, section) => { app.used('long'); study = { r, v, section }; }}
          onBookmark={(r) => { app.used('long'); app.toggleBookmark(r); }}
          onLike={(r) => { app.used('double'); app.toggleLike(r); }}
          onNote={(r, v) => { app.used('long'); study = { r, v, section: 'notes' }; }}
          onShare={(r, v) => { app.used('long'); share(r, v); }}
          onExplain={(r, v, focus, question) => { app.used('ai'); study = { r, v, section: 'explain', focus, question }; }}
          onTv={openTvSheet}
        />
        <!-- a screen reader is told where the reader is now (not over the read-aloud voice) -->
        <p class="sr-only" aria-live="polite">{listening === 'playing' ? '' : currentLabel}</p>
        <header class="top">
          <div class="pills">
            <button class="pill nav" onclick={() => step(-1)} aria-label={t(lang, 'prevChapter')} title={t(lang, 'prevChapter')}><Icon name="chevron-left" size={18} /></button>
            <button class="pill tr" onclick={() => { app.used('pills'); trSheet = true; }} aria-haspopup="dialog" aria-label={t(lang, 'translation')} title={t(lang, 'translation')} lang={manifest.lang}>{pillLabel}<Icon name="chevron-down" size={14} /></button>
          </div>
          <div class="pills">
            <button class="pill title" onclick={() => { app.used('pills'); picker = true; }} aria-label={currentLabel}>
              <span>{chapterLabel} <span class="ch">{current.ch}</span></span>
              <Icon name="chevron-down" size={16} />
            </button>
            <button class="pill nav" onclick={() => step(1)} aria-label={t(lang, 'nextChapter')} title={t(lang, 'nextChapter')}><Icon name="chevron-right" size={18} /></button>
          </div>
        </header>
        {#if listening !== 'off'}
          <ListenBar
            {lang}
            playing={listening === 'playing'}
            rate={app.settings.listenRate}
            onToggle={toggleListen}
            onPrev={() => listenStep(-1)}
            onNext={() => listenStep(1)}
            onRate={listenRate}
            onClose={stopListening}
          />
        {/if}
    </div>

    {#if view === 'tv'}
      <TvMode
        {book}
        {meta}
        {books}
        {current}
        {lang}
        textLang={manifest.lang}
        abbr={manifest.abbr}
        redLetters={app.settings.redLetters}
        theme={app.settings.tvTheme}
        autoAdvance={app.settings.tvAutoAdvance}
        receiver={tvReceiver}
        fromTap={tvFromTap}
        onGo={tvGo}
        {onRemote}
        onExit={exitTv}
      />
    {:else if view === 'plan'}
      <PlanView {books} {lang} onNavigate={navigate} />
    {:else if view === 'saved'}
      <SavedView {books} {lang} {translation} onNavigate={navigate} onEditNote={editNote} />
    {:else if view === 'search'}
      <SearchView {books} {lang} {translation} index={bookIndex} onNavigate={navigate} />
    {:else if view === 'settings'}
      <SettingsView {lang} {offlineReady} {translations} {manifest} onTvSheet={openTvSheet} onTour={replayTour} />
    {/if}

    {#if !study && view !== 'tv'}
      <nav class="bottom" aria-label="main">
        {#each NAV as n (n.view)}
          <button class:on={view === n.view} onclick={() => go(n.view)} aria-label={t(lang, n.label)} title={t(lang, n.label)} aria-current={view === n.view ? 'page' : undefined}>
            <Icon name={n.icon} size={24} stroke={view === n.view ? 2 : 1.6} />
          </button>
        {/each}
      </nav>
    {/if}

    {#if trSheet}
      <TranslationSheet
        {lang}
        {translations}
        value={translation}
        usable={(id) => id !== ESV_ID || !!esvKey()}
        onPick={pickTranslation}
        onSettings={() => { trSheet = false; view = 'settings'; }}
        onClose={() => (trSheet = false)}
      />
    {/if}
    {#if tvSheet}
      <TvSheet
        {lang}
        url={tvUrl(appBase(), current, translation)}
        {canPresent}
        presenting={!!presentConn}
        onTvHere={() => enterTv(true)}
        onPresent={present}
        onStopPresent={stopPresent}
        onCopy={copyTvLink}
        onClose={() => (tvSheet = false)}
      />
    {/if}
    {#if picker}
      <Picker {books} {current} {lang} index={bookIndex} onPick={(r) => { picker = false; navigate(r); }} onClose={() => (picker = false)} />
    {/if}
    {#if study}
      <StudyPage
        r={study.r}
        verse={study.v}
        {books}
        {lang}
        {translation}
        {manifest}
        section={study.section}
        focus={study.focus ?? null}
        question={study.question}
        note={app.notes[refKey(study.r)]?.text ?? ''}
        aiEnabled={!!aiEndpoint}
        helpsEnglish={app.settings.helpsEnglish}
        wordsOriginalFirst={app.settings.wordsOriginalFirst}
        onHelpsEnglish={(on) => app.update('helpsEnglish', on)}
        onSaveNote={(text) => study && app.setNote(study.r, text)}
        onShare={(n) => study && share(study.r, study.v, n)}
        onWhatsApp={(n) => study && whatsappText(shareText(study.r, study.v, n))}
        onAsk={(m, sel) => (study ? askAi(m, study.r, study.v, sel) : Promise.reject(new Error('')))}
        onNavigate={(r) => { study = null; navigate(r); }}
        onClose={() => (study = null)}
        onToast={showToast}
      />
    {/if}
  {/if}

  {#if tour}
    <Tour {lang} stops={tour.stops} remind={tour.remind} onClose={closeTour} />
  {/if}

  {#if toast}
    <div class="toast" role="status">{toast}</div>
  {/if}
</div>

<style>
  .shell { position: relative; height: 100%; overflow: hidden; }
  .reader { position: absolute; inset: 0; }
  .reader.off { visibility: hidden; pointer-events: none; }
  /* room for the read-aloud player under the top bar (Feed pads its cards by it) */
  .reader.listening { --listen-h: 48px; }
  .center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 24px; text-align: center; }
  .top {
    position: absolute;
    top: 0; left: 0; right: 0;
    height: calc(var(--top-h) + var(--safe-top));
    padding: var(--safe-top) 14px 0;
    display: flex; align-items: center; justify-content: space-between;
    background: linear-gradient(var(--bg) 65%, transparent);
    z-index: 5;
    pointer-events: none;
  }
  .pills { display: flex; gap: 8px; pointer-events: auto; min-width: 0; }
  .pills .pill { min-width: 0; overflow: hidden; }
  .pills .pill.nav { flex: none; min-width: 38px; }
  /* Size of buttons and menus at 130% or more: the four pills still fit side by side */
  :global(:root[data-big]) .top { padding-left: 6px; padding-right: 6px; gap: 4px; }
  :global(:root[data-big]) .pills { gap: 4px; }
  :global(:root[data-big]) .pills .pill { padding: 0 9px; gap: 3px; }
  :global(:root[data-big]) .pills .pill.nav { padding: 0; min-width: 30px; }
  .pill.tr { font-weight: 700; letter-spacing: 0.02em; white-space: nowrap; gap: 4px; padding: 0 12px; }
  .pill.title { max-width: calc(46vw / var(--zoom, 1)); white-space: nowrap; }
  .pill.title > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pill.title .ch { color: var(--fg-muted); }
  .bottom {
    position: absolute;
    left: 0; right: 0; bottom: 0;
    height: calc(var(--nav-h) + var(--safe-bottom));
    padding-bottom: var(--safe-bottom);
    display: grid; grid-template-columns: repeat(5, minmax(0, 1fr));
    background: var(--bg-elev);
    border-top: 1px solid var(--line);
    z-index: 5;
  }
  .bottom button { display: flex; align-items: center; justify-content: center; color: var(--fg-muted); }
  .bottom button.on { color: var(--fg); }
  .toast {
    position: absolute; left: 50%; bottom: calc(var(--nav-h) + var(--safe-bottom) + 16px);
    transform: translateX(-50%);
    background: var(--fg); color: var(--bg);
    padding: 10px 16px; border-radius: 999px; font-size: 14px;
    max-width: calc(90vw / var(--zoom, 1)); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    z-index: 50;
  }
</style>
