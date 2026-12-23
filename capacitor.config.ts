import type { CapacitorConfig } from '@capacitor/cli';

// The Android app: the web app built with APP_TARGET=android (dist-android/)
// inside a WebView. See android/README.md.
const config: CapacitorConfig = {
  // The app's permanent identity on Google Play. It cannot be changed after the
  // first upload; it is repeated in android/app/build.gradle (namespace,
  // applicationId) and in the package of MainActivity.
  appId: 'io.github.selvabenz.suvadi',
  appName: 'Suvadi',
  webDir: 'dist-android',
  plugins: {
    SystemBars: {
      // index.html asks for viewport-fit=cover and the CSS pads for the status
      // and gesture bars itself (--safe-top, --safe-bottom)
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;
