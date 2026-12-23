import { registerPlugin, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Share } from '@capacitor/share';
import { KeepAwake } from '@capacitor-community/keep-awake';

// The Android app (android/, built with APP_TARGET=android) is this same web
// app inside a WebView. main.ts loads this file only there (__NATIVE__), so the
// website never downloads it. It fills in what a WebView lacks compared with a
// browser, using the web APIs' own names so the rest of the app has no
// "am I in the app?" branches:
//   navigator.share     -> Android's share sheet
//   navigator.wakeLock  -> keep the screen on (TV mode)
//   the Back button     -> close what is open, else leave the app
//   status bar icons    -> dark on a light theme, light on a dark one
//   the window colour   -> the theme's background (ShellPlugin.java, in android/)

const Shell = registerPlugin<{ setBackground(options: { color: string }): Promise<void> }>('Shell');

type BackHandler = () => boolean;
let onBack: BackHandler | null = null;

/** The app shell says what Back closes; it returns false when nothing was open. */
export function setBackHandler(fn: BackHandler | null): void {
  onBack = fn;
}

/**
 * A dark background needs light status-bar icons, and the other way round;
 * 'system' follows the phone's own dark mode, as the System theme does.
 * `color` (#rrggbb) is the background itself, for the strips behind the status
 * and gesture bars on a WebView that cannot draw under them.
 */
export function setBars(background: 'dark' | 'light' | 'system', color: string): void {
  const style = background === 'dark' ? SystemBarsStyle.Dark : background === 'light' ? SystemBarsStyle.Light : SystemBarsStyle.Default;
  SystemBars.setStyle({ style }).catch(() => {});
  if (/^#[0-9a-f]{6}$/i.test(color)) Shell.setBackground({ color }).catch(() => {});
}

export function installNative(): void {
  if (!navigator.share) {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      // rejects when the reader closes the share sheet, like the browser's own
      value: async (data: ShareData = {}) => {
        await Share.share({ title: data.title, text: data.text, url: data.url });
      },
    });
  }

  if (!('wakeLock' in navigator)) {
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        async request() {
          await KeepAwake.keepAwake();
          return {
            released: false,
            type: 'screen',
            async release() {
              this.released = true;
              await KeepAwake.allowSleep();
            },
            addEventListener() {},
            removeEventListener() {},
          };
        },
      },
    });
  }

  App.addListener('backButton', () => {
    if (!onBack?.()) App.minimizeApp().catch(() => {});
  }).catch(() => {});
}
