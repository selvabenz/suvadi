// Pictures for the Google Play listing, made from the Android build itself:
//   npm run android:web && node tools/play-store-shots.mjs
// Writes android/play-store/phone-1..5.png (1080 x 1920) and
// feature-graphic.png (1024 x 500). PW_CHANNEL=msedge uses the installed Edge.
import { spawn } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'android', 'play-store');
const port = 4175;
const base = `http://localhost:${port}/`;

const server = spawn(`npx vite preview --outDir dist-android --port ${port} --strictPort`, { cwd: root, shell: true, stdio: 'ignore' });
const stop = () => {
  // the shell's child (vite) too
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(server.pid), '/t', '/f'], { stdio: 'ignore' });
  else server.kill();
};

async function ready() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(base)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('the preview server did not start: run npm run android:web first');
}

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });
try {
  await ready();
  const phone = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await phone.newPage();

  /** Open the app with this saved state (any saved state also skips the first-run tour). */
  async function open(state) {
    await page.goto(base);
    await page.evaluate((s) => localStorage.setItem('suvadi:v1', JSON.stringify(s)), state);
    await page.goto(base);
    await page.locator('.card .text').first().waitFor();
    await page.evaluate(() => document.fonts.ready);
  }
  const shot = async (name) => {
    await page.waitForTimeout(700); // let sheets and pages finish sliding in
    await page.screenshot({ path: join(out, name) });
    console.log(name);
  };
  const card = (key) => page.locator(`.card[data-key="${key}"]`);

  // 1. the reader, in Tamil
  await open({ settings: { lang: 'ta', theme: 'light' }, place: { book: 'JHN', ch: 3, v: 16 } });
  await card('3:16').locator('.text').waitFor();
  await shot('phone-1.png');

  // 2. the study page of that verse
  await card('3:16').locator('.rail button[aria-expanded]').click();
  await card('3:16').locator('.menu button').first().click();
  await page.locator('.page[role=dialog]').waitFor();
  await page.locator('.page [role=tab]').last().click(); // Helps: notes and key terms, in Tamil
  await page.waitForLoadState('networkidle');
  await shot('phone-2.png');

  // 3. reading plans
  await open({ settings: { lang: 'ta', theme: 'light' }, place: { book: 'PSA', ch: 23, v: 1 } });
  await page.locator('nav.bottom button').nth(1).click();
  await shot('phone-3.png');

  // 4. a dark theme
  await open({ settings: { lang: 'ta', theme: 'dark' }, place: { book: 'PSA', ch: 23, v: 1 } });
  await card('23:1').locator('.text').waitFor();
  await shot('phone-4.png');

  // 5. the Literal Text in English
  await open({ settings: { lang: 'en', theme: 'sepia', translation: 'en-ult' }, place: { book: 'ROM', ch: 8, v: 28 } });
  await card('8:28').locator('.text').waitFor();
  await shot('phone-5.png');
  await phone.close();

  // The feature graphic: the icon, the name and one line, on the icon's brown.
  const wide = await browser.newContext({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 });
  const g = await wide.newPage();
  await g.goto(base);
  await g.evaluate(() => {
    document.documentElement.removeAttribute('style');
    document.body.innerHTML = `
      <div style="position:fixed;inset:0;z-index:999;background:#5b3a1e;display:flex;align-items:center;justify-content:center;gap:56px;font-family:'Meera Inimai',sans-serif;color:#faf7f2">
        <img src="icons/icon.svg" width="260" height="260" style="border-radius:58px;box-shadow:0 12px 40px rgba(0,0,0,.35)" alt="">
        <div>
          <div style="font-size:92px;line-height:1.1">சுவடி</div>
          <div style="font-size:44px;line-height:1.3;color:#e8d6b8">Suvadi</div>
          <div style="font-size:26px;line-height:1.4;margin-top:18px;color:#d9b280">The Bible, one verse at a time</div>
        </div>
      </div>`;
  });
  await g.locator('img').evaluate((img) => img.decode());
  await g.evaluate(() => document.fonts.ready);
  await g.waitForTimeout(500);
  await g.screenshot({ path: join(out, 'feature-graphic.png') });
  console.log('feature-graphic.png');
  await wide.close();
} finally {
  await browser.close();
  stop();
}
