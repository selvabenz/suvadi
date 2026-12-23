# Suvadi · சுவடி

The Bible in Indian languages, one verse per screen. Swipe to the next verse,
open a short study on any verse, follow a reading plan, keep your place. Works
offline after the first visit and installs to the phone's home screen as a PWA
(Android and iPhone).

A *suvadi* (சுவடி) is a palm-leaf manuscript: Scripture in South India was read
from stacks of narrow leaves, one portion per leaf. This app reads the same way.

The first translation is the **Tamil Indian Revised Version (IRV)** from Bridge
Connectivity Solutions (CC BY-SA 4.0). The data layout is built for more
translations to be added beside it (see *Adding a translation*).

Live: <https://selvabenz.github.io/suvadi/> (published from `main` by GitHub Actions).

There is also an **Android app** for Google Play, built from the same code
with the Tamil IRV and the ULT inside it (and the ESV online): see
[android/README.md](android/README.md).

## What is on screen

| Tab | What it does |
|---|---|
| **வாசி / Read** | One verse per screen, vertical snap scroll. Section headings and Psalm titles appear above the verse they introduce. Words of Jesus in red (switchable). Footnote and cross-reference markers inline. Double-tap a verse to like it (red heart); long-press, or tap ⋯, for the icon-only study, bookmark, note and share menu. Swipe right for the next chapter, left for the previous one (or the arrow keys on a desktop). Tap ✦ to explain: the verse turns into tappable words; circle a word or phrase and open its explanation. Tap with two fingers to share the verse on WhatsApp. Book introductions (the translation's own `\ip` paragraphs) are the first card of each book. |
| **Easier to see and to use without sight** | A High contrast theme (white on black, yellow accent); text size up to 300%; Size of buttons and menus up to 150% (the whole app is zoomed); Bold text. Keyboard focus always shows a ring; the up and down arrow keys move verse by verse; dialogs take the focus, keep Tab inside and give the focus back when closed; a screen reader is told the reference when the verse changes and skips the empty off-screen cards. |
| **Dictation** | Where the browser can listen (Chrome, Edge, Safari): a microphone beside the Explain buttons asks a spoken question about the verse; in Explain word, saying a word marks it in the verse; in Dig deeper the microphone fills the question box. In Chrome the sound goes to Google's speech service to be turned into text, and Settings says so. |
| **Study page** | A full page for the verse: a Back pill, the verse in a quote card with a copy button, and tabs: **My note** (save on the device; share it with the verse, or to WhatsApp, with two icon buttons), **Footnotes**, **Cross refs** (the translation's own and OpenBible.info related verses), **Words** (Hebrew/Greek words from STEP Bible, each linked to its Translation Words article) and **Helps** (unfoldingWord Translation Notes and key terms). Every section is a card with a copy button. In the ULT each note shows the English words it is about, and Explain lists the original words under a circled phrase. |
| **திட்டம் / Plan** | Four plans computed from the canon: whole Bible in a year, NT in 90 days, Psalms in 30, Gospels in 40. Per-day chapter ranges, mark done, days behind, reading streak. |
| **TV** | "Show on a TV" (verse ⋯ menu or Settings): TV mode on this screen (one verse very large, screen kept awake, arrow keys / TV remote / swipe / tap to move, optional auto-advance) for phone screen mirroring; a QR code and link that opens the verse in TV mode on a smart TV's browser; "Present on TV" from desktop Chrome/Edge to a Chromecast or connected display, following the reader verse by verse. Links: `?ref=JHN.3.16&t=ta-irv` opens a verse, `?tv=1&ref=…` opens TV mode. A phone cannot present a web page to a TV itself; use its own Cast / Smart View / AirPlay mirroring with TV mode. |
| **சேமித்தவை / Saved** | Bookmarks, liked verses and notes, stored only on the device. |
| **தேடு / Search** | Recent references and recent searches (on the device, with Clear). A typed reference in any shipped language: the long name, short name, abbreviation or header from the USFM of every translation ("யோவான் எழுதின நற்செய்தி 3:16", "யோவா 3:16", "John 3:16"), common English abbreviations ("Jn 3:16-18", "I John 1", "Song of Solomon 2", "Ps 23"), a chapter alone or a book alone; or a substring search over the whole Bible. |
| **அமைப்புகள் / Settings** | Grouped cards: Reading (translation: Tamil, Hindi, Malayalam and Punjabi IRV, Literal Text ULT, ESV online; also from the Bible menu on the top-left pill; theme, font, text size, line spacing, alignment, red letters, chapter:verse label, headings), Language, TV (show on a TV, auto-advance, TV theme), Explain (AI), Gestures, App, About. |

Everything the reader does stays in `localStorage` on the device. There is no
account, no server and no analytics. (Two things do leave the device, both only
when asked for: an Explain question, and sound spoken into a microphone button,
which the browser may send to its maker's speech service.)

## Layout

```
.github/workflows/deploy.yml   check + test + build on every push to main, publish dist/ to GitHub Pages
.github/workflows/android.yml  the Android app: debug APK and release bundle on a version tag, by hand, and on Android pull requests
android/                       the Android app (Capacitor): Gradle project, icon, signing; bibles.json lists the Bibles packed into it (see android/README.md)
capacitor.config.ts            the Android app's id, name and web folder
worker/                        Cloudflare Worker between Explain and BT Servant (holds the key; own deploy, see worker/README.md)
bt-servant-proxy.ts            the same for npm run dev: /api/explain with the key from .env.local
tools/build_data.py            USFM + OpenBible + STEP  ->  public/data/   (Python 3.12, stdlib only)
tools/uw_study.py              unfoldingWord Translation Notes / Words / Academy  ->  public/data/
tools/build_helps_lang.py      Notes and key terms in Hindi, Tamil, Malayalam and Punjabi  ->  public/data/helps/
tools/fetch_uw.py              one-time download of the unfoldingWord sources (ULT, tN, tWL, tW, tA)
tools/migrate_data.py          one-time move of a pre-Suvadi data folder into the per-translation layout
tools/tests/                   unit tests for the parser (python -m unittest discover -s tools/tests)
tools/make_icons.ps1           renders public/icons/icon.svg to PNG with headless Edge
tools/android.mjs              the Android build steps behind npm run android:*
tools/android-assets.ts        Vite plugin: the Android build gets only the Bibles in android/bibles.json
public/privacy.html            the privacy policy (website and Android app)
public/data/translations.json  the translations in the app: id, language, names, licence
public/data/<id>/manifest.json book list, book names, chapter/verse counts, licence, source hashes
public/data/<id>/books/*.json  66 files per translation: intro, headings, verses, footnotes, cross-references
public/data/xrefs/*.json       66 files: OpenBible cross-references per verse (top 12 by votes), shared
public/data/words/*/*.json     1,189 files: STEP words per chapter (loaded on demand), shared
public/data/en-ult/align/      ULT word alignment per chapter: Hebrew/Greek tokens and English spans
public/data/tn/ twl/           Translation Notes and Words links per chapter, with ULT highlight spans, shared
public/data/tw/ ta/            Translation Words articles (953) and the Academy articles notes cite, shared
public/fonts/                  Meera Inimai (regular), OFL
src/lib/a11y.ts                focus handling shared by the dialogs
src/lib/native.ts              Android app only: the Back button, the share sheet, the screen kept on, status-bar icons
src/lib/speech.ts              dictation without a browser: the recogniser's language tag, matching a spoken word; the next and previous verse
src/lib/speaker.svelte.ts      dictation: the browser's SpeechRecognition
src/lib/                       data loading, reference parsing, verse layout, plan builder, i18n, state, BT Servant call (bts.ts)
src/lib/components/            Feed, VerseCard, Picker, StudySheet (+ Tabs, NotesTab, FootnotesTab, XrefsTab, WordsTab, HelpsTab, HelpArticle, ExplainPanel, AskBox), PlanView, SavedView, SearchView, SettingsView, MicButton
src/lib/__tests__/             Vitest tests for refs, plan, layout, gestures, study helpers, Markdown-lite, the AI client and BT Servant helpers
```

## Build and run

```bash
npm install
npm run check      # svelte-check
npm run test       # vitest
npm run build      # vite build -> dist/ (service worker included)
npm run test:e2e   # browser tests of the built app (Playwright; PW_CHANNEL=msedge to use the installed Edge)
npm run preview    # serve dist/ locally
npm run dev        # dev server at http://localhost:5173
```

The Android app (JDK 21 and the Android SDK; details in [android/README.md](android/README.md)):

```bash
npm run android:web      # its web part -> dist-android/
npm run test:android     # browser tests of that build
npm run android:apk      # a debug APK to try on a phone
npm run android:bundle   # the signed release bundle (.aab) for Google Play
```

Regenerate the data when a translation's text or a dataset changes:

```bash
python tools/build_data.py \
  --usfm "D:/Claude Lab/IRV Tamil" \
  --xrefs path/to/cross_references.txt \
  --step "D:/Claude Lab/STEPBible-Data-master/Translators Amalgamated OT+NT"
python -m unittest discover -s tools/tests -v
```

`--usfm` defaults to the path above and the translation flags default to the
Tamil IRV. Without `--xrefs` or `--step` the shared study files already in
`public/data/` are kept (with their provenance in the manifest); if there are
none, those sections are hidden. Each `manifest.json` records the SHA-256 of
every input file.

`--edition 2026` tags a text with an edition, shown as "2026 பதிப்பு" /
"2026 edition" in the Bible menu and in Settings → Credits. The Tamil IRV 2026
edition was built from a copy of the 66 book files (`NNxxxIRVTam.SFM`) of the
Paratext project `C:\My Paratext 9 Projects\IRVTam`: copy them out first rather
than pointing `--usfm` at the project folder, which also holds UTF-16 backup
`.sfm` files the build would try to read.

### The ULT and the unfoldingWord helps

```bash
python tools/fetch_uw.py --into "D:/Claude Lab/uW"     # v91 zips + 7 draft books, writes SOURCES.json
python tools/build_data.py --usfm "D:/Claude Lab/uW/en_ult" --id en-ult --lang en --script Latn \
  --name "Literal Text (ULT)" --name-en "Literal Text (ULT)" --abbr ULT --publisher "" \
  --licence "CC BY-SA 4.0" --licence-url https://creativecommons.org/licenses/by-sa/4.0/ \
  --attribution "The original work by unfoldingWord is available from unfoldingword.org/ult" \
  --changes "Word alignment moved to side files; milestones removed; {supplied} kept as offsets" --release v91 \
  --tn "D:/Claude Lab/uW/en_tn" --twl "D:/Claude Lab/uW/en_twl" --tw "D:/Claude Lab/uW/en_tw" --ta "D:/Claude Lab/uW/en_ta"
```

The ULT's word alignment (`\zaln-s … \w …\w* … \zaln-e\*`) is stripped into
`en-ult/align/`, and each Translation Note's or Words link's Hebrew/Greek quote
is resolved at build time to the English words it covers, so the reader can
highlight them without the original-language texts. Notes and Words apply to
every translation by reference; highlighting needs the ULT. The build then
refreshes the `study` flags of every translation in `translations.json`.

### Adding a translation

Run the build once more with the new text and its own identity. The shared
cross-references and words are reused, so `--xrefs` and `--step` are not needed
again:

```bash
python tools/build_data.py --usfm "path/to/IRV Hindi" \
  --id hi-irv --lang hi --script Deva \
  --name "हिन्दी IRV" --name-en "Hindi IRV" --abbr IRV \
  --publisher "Bridge Connectivity Solutions" --licence "CC BY-SA 4.0"
```

That writes `public/data/hi-irv/` and adds the entry to `translations.json`;
Settings then shows a translation picker. Bookmarks, notes, the reading place
and plan progress are verse references, so they carry across translations.
A text that does not follow the English (NRSV) versification the shared study
data uses should be built with `--no-study`.

What is still single-language: the UI strings (`src/lib/i18n.ts`, Tamil and
English), the bundled font (Meera Inimai; other scripts fall back to the
system font), and the typed-reference parser's English book names.

## ESV (online only)

The English Standard Version is © Crossway and is not bundled. The app reads it
from Crossway's ESV API (https://api.esv.org) one chapter at a time, keeps at
most 500 verses in memory and never writes ESV text to the device. It needs an
API key: set `VITE_ESV_API_KEY` at build time, or each reader pastes their own
key in Settings. The ESV copyright notice is shown in Settings > Credits, and
shared verses end with "(ESV)". Use is limited to Crossway's non-commercial API
terms.

## Explain with BT Servant

The Explain box answers questions with unfoldingWord's BT Servant. BT Servant
does not accept calls from web pages and its key must stay secret, so the live
site asks a Cloudflare Worker (`worker/`, https://suvadi-explain.suvadi.workers.dev/)
that holds the key, and `npm run dev` uses a local proxy with
`BTSERVANT_API_KEY` from `.env.local`. Neither the key nor the proxy is ever in
a build. The Worker has its own deploy: pushing to `main` does not update it.

How it works, what is sent, deploying, changing the key and troubleshooting:
[worker/README.md](worker/README.md).

## Deploy

Every push to `main` runs `.github/workflows/deploy.yml`: `npm ci`, `check`,
`test`, `build` with `BASE_PATH=/suvadi/`, then publishes `dist/` to GitHub
Pages. In the repository settings, *Pages → Build and deployment → Source* must
be **GitHub Actions** (once). A root domain needs a build with no `BASE_PATH`.

## Data decisions

- **The parser is small and strict.** It handles exactly the markers found in
  the 66 IRV Tamil files (`\s \r \d \ms \p \m \pi \q \q1-3 \qr \b \is \ip \iot \io1`
  paragraph-level; `\f \x \wj \k \qs \ior` inline) and raises on anything else,
  so a new marker in a revised text is a visible error, not dropped text.
  `--inventory` prints the marker census.
- **Headings attach to the verse they introduce** (`\s` and `\r` go on the next
  `\v`), matching the IRV's own order on the page. `\ms` ("அத்தியாயம் N") is
  dropped because the chapter number already says it. `\d` Psalm titles are
  kept as a `superscription` on verse 1.
- **Offsets, not markup.** A verse is plain text plus character offsets for
  footnotes, cross-references and words-of-Jesus ranges. The UI never parses
  USFM.
- **The translation's own cross-references are resolved by the book's `\toc3`
  abbreviations** (6,513 of 6,514 IRV Tamil targets resolve; the one left is a
  range across two books and is shown as text). Ranges across chapters and
  whole-chapter targets are kept.
- **OpenBible rows with zero or negative votes are dropped**, and each verse
  keeps its 12 most-voted targets.
- **STEP words**: NT words present in Nestlé-Aland are shown plainly; words only
  in the Traditional (TR) text are flagged `†`, since the IRV follows that
  tradition in places; words only in "other" editions are left out. OT words
  use the English (NRSV) versification column, which is the IRV's, and the root
  Strong's number rather than the prefix particle. Qere/Ketiv rows are flagged.
- **Study data is shared across translations** because it is keyed by English
  versification, not by any translation's wording. A translation's manifest
  says whether it can use it (`study.xrefs`, `study.words`).
- **Offline: the default translation is precached, the rest on demand.** The
  service worker precaches `translations.json` and the default translation's
  66 book files; another translation's books, and all study data, are cached
  the first time they are read.
- **Fonts are bundled, not fetched.** The app makes no network request outside
  its own origin.

## Verified

- `python -m unittest discover -s tools/tests`: 37 parser and data tests.
- Full data build on the 66 real IRV Tamil files: 1,189 chapters, 31,092 verse
  records (two are bridges: Luke 1:68-79, Revelation 12:17-18), 1,419
  footnotes, 3,414 cross-references.
- `npm run check`, `npm run test` (94 unit tests), `npm run build` and
  `npx playwright test` (50 browser tests in `e2e/`: reader speed and place, dictation, accessibility,
  long words, study page, notes to WhatsApp, explain, TV link / QR /
  presenting, Bible menu, search and history, settings) run in the deploy
  workflow on every push; a failing test stops the deploy.

## Open items

- The Tamil UI strings in `src/lib/i18n.ts` were written in one pass and need a
  native review.
- Search is a plain substring match; it does not normalise sandhi or spelling
  variants.
- Dictation is tested against a simulated speech API only; try it in Tamil,
  Hindi, Malayalam and Punjabi on a real Android phone and an iPhone.
- Used on an Android phone; not yet tried on an iPhone (where there is no
  element fullscreen for TV mode).
- "Present on TV" (desktop Chrome/Edge to a Chromecast or display) is tested
  against a simulated Presentation API only; treat it as experimental.
- Seven ULT books (NUM 1CH 2CH ECC ISA JER EZK) are unfoldingWord drafts and
  are marked "Draft"; refresh them after the next unfoldingWord release.
- Placing a Translation Note on the ULT's English words ignores word order, so
  a repeated small word can be highlighted at the wrong place in a long verse.
- The Translation Notes book and chapter introductions are built
  (`tn/<BOOK>/intro.json`) but not shown yet.
- The Android app is built and was tried in an emulator (android/README.md,
  *What was tried on a device*), not yet on a real phone, and it is not on
  Google Play yet. An iPhone app (the same Capacitor project with an `ios/`
  folder) is not started.

## Licence

The application code is released under the GNU General Public License v3.0
(see `LICENSE`). The Scripture text and the other datasets keep their own
licences; `LICENSES.md` lists them.
