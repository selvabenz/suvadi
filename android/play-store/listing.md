# Google Play listing (draft)

Text and pictures for *Store listing* in Play Console. The wording is a
starting point: change it freely. Play's limits: title 30 characters, short
description 80, full description 4,000.

## App name

```
Suvadi: Tamil Bible (IRV)
```

## Short description

```
The Tamil Bible, one verse per screen. Reads offline, with study notes & plans.
```

## Full description

```
Suvadi (சுவடி) is a Bible reader made for the phone: one verse fills the screen, and a swipe brings the next. A suvadi is a palm-leaf manuscript; Scripture in South India was once read from a stack of narrow leaves, one portion on each. This app reads the same way.

BIBLES
• Tamil Indian Revised Version (IRV), 2026 edition: inside the app, reads without internet
• Literal Text (ULT) in English: inside the app, reads without internet
• English Standard Version (ESV): read online
More Indian-language Bibles will be added in later versions.

READ
• One verse per screen; swipe up and down for verses, sideways for chapters
• Section headings, footnotes and cross-references in place
• Words of Jesus in red (can be turned off)
• Book introductions
• Search the whole Bible, or type a reference in Tamil or English ("யோவான் 3:16", "Jn 3:16")

STUDY
• A study page for every verse: footnotes, cross-references, the Hebrew and Greek words behind the verse, translation notes and key terms (in Tamil where available)
• Explain: ask a question about a verse or a word and get an answer in Tamil (needs internet)
• Your own notes on any verse

KEEP GOING
• Four reading plans: the Bible in a year, the New Testament in 90 days, Psalms in 30 days, the Gospels in 40 days
• Bookmarks, liked verses and notes
• Share a verse, with your note if you like

EASY ON THE EYES
• Light, dark, sepia, high-contrast and other themes; a choice of Tamil fonts
• Text up to three times larger, larger buttons, bold text
• Works with a screen reader

ON A TV
• TV mode shows one verse very large, for a group; mirror your phone's screen to the TV

PRIVATE
• No account, no advertising, no tracking
• Your bookmarks, notes and settings stay on your phone
• Free and open source: github.com/selvabenz/suvadi

Tamil IRV © Bridge Connectivity Solutions, CC BY-SA 4.0. Literal Text (ULT) and study helps by unfoldingWord, CC BY-SA 4.0. Scripture quotations marked ESV are from the ESV® Bible, © 2001 by Crossway. Cross-references from OpenBible.info; original-language words from STEP Bible (Tyndale House, Cambridge), CC BY 4.0.
```

## Pictures

| What Play asks for | File |
|---|---|
| App icon, 512 x 512 | `public/icons/icon-512.png` |
| Feature graphic, 1024 x 500 | `android/play-store/feature-graphic.png` |
| Phone screenshots (at least 2) | `android/play-store/phone-1.png` … `phone-5.png` |

They are made from the Android build itself by
`node tools/play-store-shots.mjs` (after `npm run android:web`); run it again
after a change to the look of the app.

## Other answers

- Category: Books & Reference. Tags: Bible.
- Contact details: an e-mail address is required; Play shows it publicly.
- Privacy policy: `https://selvabenz.github.io/suvadi/privacy.html`
- The *App content* forms: see `android/README.md`.
