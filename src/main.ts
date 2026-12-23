import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';

if (__NATIVE__) {
  // The Android app: its files are inside the app, so there is no service
  // worker; lib/native.ts fills in what a WebView lacks.
  (await import('./lib/native')).installNative();
} else {
  const { registerSW } = await import('virtual:pwa-register');
  registerSW({ immediate: true });
}

const app = mount(App, { target: document.getElementById('app')! });

export default app;
