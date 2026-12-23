# Suvadi for Android

The Android app is the same web app as the website, packed inside an Android
shell with [Capacitor](https://capacitorjs.com). The Bibles and the study data
are inside the app, so it reads offline from the first start. It is built as an
Android App Bundle (`.aab`) for Google Play.

| | |
|---|---|
| Application id | `io.github.selvabenz.suvadi` |
| Android versions | 8.0 (API 26) and later; built for Android 17 (API 37) |
| Size | about 43 MB to download (release bundle of 1.0.0) |
| Permissions | Internet only (Explain and the online ESV) |
| Version | `version` in `package.json` (1.2.3 becomes version code 10203) |

## The Bibles in the app

`android/bibles.json` lists the translations packed into the app:

```json
{ "translations": ["ta-irv", "en-ult"] }
```

The ESV is not in the list: it is never stored, and is read online from
Crossway as on the website.

**To add a Bible in a later release**, add its id (the folder name under
`public/data/`, as in `public/data/translations.json`) to the list, raise
`version` in `package.json`, and build. For example `"hi-irv"` adds the Hindi
IRV and, with it, the study notes and key terms in Hindi. A translation that is
not on the website yet is added there first (README, *Adding a translation*).
The build stops if an id is not known. Each IRV adds about 4 MB to the
download, and its study helps another 3 to 10 MB.

Readers get the new Bible with the app update; their bookmarks, notes and
place are kept.

## Build

Needs Node 24, JDK 21 and the Android SDK (platform 37). `JAVA_HOME` and
`ANDROID_HOME` are used when set; otherwise `~/.jdks/jdk-21*` and the Android
Studio SDK folder are tried.

```bash
npm install
npm run android:web      # the web part -> dist-android/
npm run test:android     # browser tests of it (PW_CHANNEL=msedge uses the installed Edge)
npm run android:apk      # a debug APK to try on a phone:  android/app/build/outputs/apk/debug/app-debug.apk
npm run android:bundle   # the release bundle for Google Play: android/app/build/outputs/bundle/release/app-release.aab
```

`npm run android:sync` rebuilds the web part and copies it into `android/`
without running Gradle (then open `android/` in Android Studio, if you use it).

To try the debug APK: on the phone allow installing from the file manager or
browser you open it with, or with the phone on USB, `adb install -r app-debug.apk`.

Set in the environment before building, or in `.env.local`:

| Variable | What it is |
|---|---|
| `VITE_ESV_API_KEY` | Crossway ESV API key built into the app. Without it readers paste their own key in Settings. |
| `VITE_AI_ENDPOINT` | The Explain service. Default: the BT Servant Worker (`worker/`). |
| `VITE_PUBLIC_URL` | The website, for TV links made in the app. Default: `homepage` in `package.json`. |

## Signing

Google Play accepts a bundle only when it is signed with your **upload key**,
and every later update must be signed with the same key.

The build reads `android/keystore.properties` (never committed):

```properties
storeFile=C:/Users/you/.suvadi/suvadi-upload.jks
storePassword=...
keyAlias=suvadi-upload
keyPassword=...
```

Keep the `.jks` file and this file backed up somewhere safe outside the
repository. If the upload key is lost, Google Play support can register a new
one, because Play App Signing holds the key that readers' phones check.

A new key, if you ever need one:

```bash
keytool -genkeypair -keystore suvadi-upload.jks -storetype PKCS12 -alias suvadi-upload \
  -keyalg RSA -keysize 2048 -validity 10950 -dname "CN=Suvadi, O=Suvadi"
```

Without `keystore.properties` the bundle is built unsigned (enough to check the
build, not to upload).

### Signing in GitHub Actions

`.github/workflows/android.yml` builds the debug APK and the release bundle on
a version tag (`v1.2.3`), by hand from the Actions tab, and on pull requests
that touch the Android side; download them from the run's *Artifacts*. It signs
the bundle when these repository secrets exist (Settings > Secrets and
variables > Actions):

| Secret | Value |
|---|---|
| `SUVADI_KEYSTORE_BASE64` | the `.jks` file, base64 (`base64 -w0 suvadi-upload.jks`) |
| `SUVADI_KEYSTORE_PASSWORD` | `storePassword` |
| `SUVADI_KEY_ALIAS` | `keyAlias` |
| `SUVADI_KEY_PASSWORD` | `keyPassword` |

## Publishing on Google Play

First time:

1. In [Play Console](https://play.google.com/console) create the app: name
   *Suvadi*, default language, *App*, *Free*.
2. *Test and release > Production* (or a testing track first): create a
   release, accept **Play App Signing**, upload `app-release.aab`.
3. Fill in the *App content* forms. What is true for this app:
   - **Privacy policy**: `https://selvabenz.github.io/suvadi/privacy.html`
     (`public/privacy.html`; also linked from Settings > About).
   - **Data safety**: the app has no accounts, ads or analytics. Bookmarks,
     notes and settings stay on the device. An Explain question (the question,
     the verse and a random device id) is sent to the Explain service only when
     the reader asks; declare that as data sent off the device for app
     functionality, not shared for advertising, sent encrypted (HTTPS).
   - **Ads**: none. **App access**: everything works without signing in.
   - **Content rating**: fill in the questionnaire (reference / books).
   - **Target audience**: your choice of age groups.
4. *Store listing*: short and full description, the 512 px icon
   (`public/icons/icon-512.png`), a 1024 x 500 feature graphic, and at least
   two phone screenshots.
5. Send the release for review.

A new personal developer account must run a closed test with 12 testers for 14
days before Google lets it publish to production; an organisation account does
not have that step.

Every update: raise `version` in `package.json`, `npm run android:bundle`,
upload the new `.aab` to a new release. Google Play refuses a bundle whose
version code is not higher than the last one.

### Before the first upload: the application id

`io.github.selvabenz.suvadi` is the app's permanent identity; it cannot change
once the first bundle is uploaded. To use another one (for example under an
organisation's domain), change it **before** the first upload in
`capacitor.config.ts` (`appId`), `android/app/build.gradle` (`namespace` and
`applicationId`), `android/app/src/main/res/values/strings.xml`, and the
`package` line and folder of `MainActivity.java`.

### The ESV on Google Play

The ESV text comes from Crossway's API under its terms for non-commercial use,
which include a daily request limit for each key. A key built into the app is
shared by every reader. Check Crossway's current API terms (api.esv.org)
before publishing with a built-in key; without one, the ESV still works for a
reader who pastes their own key in Settings.

## Explain needs the Worker to allow the app

The app's pages run inside the phone as `https://localhost`, and the Explain
Worker answers only the addresses in `ALLOWED_ORIGINS` (`worker/wrangler.toml`).
`https://localhost` is in that list; the Worker must be deployed once with it
(`npx wrangler deploy --config worker/wrangler.toml`, see `worker/README.md`).
Until then Explain in the app says "Could not reach the AI service"; the rest
of the app does not depend on it.

## What was tried on a device

The 1.0.0 release build (signed, minified) in an Android 16 emulator with
WebView 133: first start and tour, reading Tamil IRV and the ULT, the ESV
online, the study page (words, notes and key terms in Tamil), Android's share
sheet, the Back button (closes the tour, the study page and TV mode; returns
from Settings to the reader; leaves the app from the reader), the status bar
on light and dark themes, the screen kept on in TV mode, reading with
airplane mode on, links opening in the browser, the launcher icon. Not yet
tried on a real phone, on Android 8 to 15, or with a screen reader (TalkBack).

## How the app differs from the website

All of it is decided at build time by `APP_TARGET=android` (the `__NATIVE__`
constant) and lives in a few places:

| | |
|---|---|
| `vite.config.ts`, `tools/android-assets.ts` | builds into `dist-android/`, without a service worker, with only the Bibles in `bibles.json` |
| `src/lib/native.ts` | the phone's Back button (closes what is open, then leaves the app), Android's share sheet, the screen kept on in TV mode, status-bar icons that suit the theme |
| `src/lib/url.ts` | TV links point to the website (the app has no address a TV could open) |
| `src/lib/speaker.svelte.ts` | no dictation (no microphone permission) |
| `capacitor.config.ts` | application id, name, web folder |
| `android/app/src/main/java/.../ShellPlugin.java` | paints the window in the theme's colour (the strips behind the status and gesture bars on WebView before 140) |
| `android/app/src/main/res/` | launcher icon (vector, from `public/icons/icon.svg`), splash colours, the name சுவடி on a phone set to Tamil |

"Present on TV" (casting from a desktop browser) is a browser feature and is
not offered in the app; TV mode on the phone's own screen, with the phone's
screen mirroring, is.

`npx cap sync android` (part of every `npm run android:*` step after `web`)
rewrites the generated files under `android/` that are not committed: the
copied web files, `capacitor.config.json` and the plugin list.
