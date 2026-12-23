import { defineConfig, devices } from '@playwright/test';

// Browser tests of the Android app's web part (npm run android:web first):
//   npm run android:web && npm run test:android
// The same build that goes inside the app, in a mobile-emulated browser. What
// only a phone can show (the Back button, the share sheet, the status bar) is
// not covered here: try the APK on a device. PW_CHANNEL=msedge uses the
// installed Edge.
const port = 4174;

export default defineConfig({
  testDir: 'e2e-android',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    ...devices['Pixel 7'],
    baseURL: `http://localhost:${port}/`,
    channel: process.env.PW_CHANNEL || undefined,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npx vite preview --outDir dist-android --port ${port} --strictPort`,
    url: `http://localhost:${port}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
