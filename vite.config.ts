import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';
import { btServantProxy } from './bt-servant-proxy.ts';
import { androidAssets } from './tools/android-assets.ts';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// GitHub Pages serves a project site under /<repo>/: the deploy workflow sets
// BASE_PATH=/suvadi/. A root domain needs no BASE_PATH.
const base = process.env.BASE_PATH ?? '/';

// The translation precached for offline reading on the first visit. Any other
// translation in data/translations.json is cached the first time it is read.
// Keep in step with DEFAULT_TRANSLATION in src/lib/data.ts.
const defaultTranslation = process.env.DEFAULT_TRANSLATION ?? 'ta-irv';

// APP_TARGET=android builds the web part of the Android app (see android/README.md):
// into dist-android/, without a service worker (the files are inside the app),
// and with only the Bibles listed in android/bibles.json.
const native = process.env.APP_TARGET === 'android';

export default defineConfig(({ command, mode }) => {
  // Explain answers from BT Servant while developing: with BTSERVANT_API_KEY in
  // .env.local, `npm run dev` serves a proxy at <base>api/explain that holds the
  // key, and the app uses it when no AI service URL is set. Builds get neither.
  const btsKey = command === 'serve' ? (loadEnv(mode, process.cwd(), '').BTSERVANT_API_KEY ?? '').trim() : '';
  const aiRoute = `${base}api/explain`;
  return {
    base,
    build: native ? { outDir: 'dist-android', copyPublicDir: false } : {},
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
      __NATIVE__: JSON.stringify(native),
      __DEV_AI_ENDPOINT__: JSON.stringify(btsKey ? aiRoute : ''),
    },
    plugins: [
      svelte(),
      ...(btsKey ? [btServantProxy({ key: btsKey, route: aiRoute })] : []),
      ...(native ? [androidAssets({ bibles: 'android/bibles.json', defaultTranslation })] : []),
      VitePWA({
        disable: native,
        registerType: 'autoUpdate',
        includeAssets: ['fonts/*.woff2', 'icons/*.png', 'icons/*.svg'],
        manifest: {
          name: 'Suvadi — சுவடி',
          short_name: 'Suvadi',
          description: 'The Bible in Indian languages, one verse at a time. Works offline.',
          lang: 'ta',
          start_url: base,
          scope: base,
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#f9f9fb',
          theme_color: '#f9f9fb',
          categories: ['books', 'education'],
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          // The default translation's whole text (66 book files + manifest) is
          // precached so the app reads offline after one visit. Other translations,
          // cross-references and original-language words are cached the first
          // time they are loaded.
          globPatterns: [
            '**/*.{js,css,html,woff2,png,svg}',
            'data/translations.json',
            `data/${defaultTranslation}/manifest.json`,
            `data/${defaultTranslation}/books/*.json`,
          ],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          navigateFallback: `${base}index.html`,
          runtimeCaching: [
            {
              // shared study data and the ULT word alignment: cached the first time each file is read
              urlPattern: ({ url }) => /\/data\/(?:xrefs|words|tn|twl|tw|ta|helps)\/|\/data\/[^/]+\/align\//.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'study-data',
                expiration: { maxEntries: 8000, maxAgeSeconds: 365 * 24 * 3600 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: ({ url }) => /\/data\/[^/]+\/(manifest\.json|books\/[^/]+\.json)$/.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'translations',
                expiration: { maxEntries: 700, maxAgeSeconds: 365 * 24 * 3600 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
      }),
    ],
    server: { port: 5173, host: true },
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  };
});
