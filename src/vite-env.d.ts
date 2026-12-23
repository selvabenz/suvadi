/// <reference types="svelte" />
/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare const __APP_VERSION__: string;
/** True in the Android app's build (APP_TARGET=android), false on the website. */
declare const __NATIVE__: boolean;

interface ImportMetaEnv {
  /** The site's default AI service (the BT Servant worker), set at build time. */
  readonly VITE_AI_ENDPOINT?: string;
  readonly VITE_ESV_API_KEY?: string;
  /** The website's address, for the TV links the Android app makes (it has no address of its own). */
  readonly VITE_PUBLIC_URL?: string;
}
/** Dev only: the local BT Servant proxy (see bt-servant-proxy.ts), or '' */
declare const __DEV_AI_ENDPOINT__: string;
