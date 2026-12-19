<script lang="ts">
  import type { Lang } from '../types';
  import { t } from '../i18n';
  import Icon from './Icon.svelte';

  // The player shown under the top bar while the reader is being read aloud:
  // previous verse, play / pause, next verse, speed, close.
  let {
    lang,
    playing,
    rate,
    onToggle,
    onPrev,
    onNext,
    onRate,
    onClose,
  }: {
    lang: Lang;
    playing: boolean;
    rate: number;
    onToggle: () => void;
    onPrev: () => void;
    onNext: () => void;
    onRate: (rate: number) => void;
    onClose: () => void;
  } = $props();

  const RATES = [0.75, 1, 1.25, 1.5];
  function faster() {
    const i = RATES.findIndex((r) => r > rate + 0.01);
    onRate(RATES[i < 0 ? 0 : i]);
  }
  const shown = $derived(`${Number(rate.toFixed(2))}×`);
</script>

<div class="listenbar" role="group" aria-label={t(lang, 'listen')}>
  <button onclick={onPrev} aria-label={t(lang, 'listenPrev')} title={t(lang, 'listenPrev')}><Icon name="skip-back" size={20} /></button>
  <button class="main" onclick={onToggle} aria-label={t(lang, playing ? 'listenPause' : 'listen')} title={t(lang, playing ? 'listenPause' : 'listen')}>
    <Icon name={playing ? 'pause' : 'play'} size={22} stroke={2} filled={!playing} />
  </button>
  <button onclick={onNext} aria-label={t(lang, 'listenNext')} title={t(lang, 'listenNext')}><Icon name="skip-next" size={20} /></button>
  <button class="rate" onclick={faster} aria-label={`${t(lang, 'listenSpeed')} ${shown}`} title={t(lang, 'listenSpeed')}>{shown}</button>
  <button onclick={onClose} aria-label={t(lang, 'listenClose')} title={t(lang, 'listenClose')}><Icon name="close" size={18} /></button>
</div>

<style>
  .listenbar {
    position: absolute;
    top: calc(var(--top-h) + var(--safe-top) + 4px);
    left: 50%;
    transform: translateX(-50%);
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 0 4px;
    border-radius: var(--r-pill);
    background: var(--bg-elev);
    box-shadow: var(--pill-shadow);
  }
  button {
    width: 44px;
    height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--r-pill);
    color: var(--fg);
  }
  button:active { background: var(--accent-soft); }
  .main { color: var(--accent); }
  /* the app's reading fonts have no multiplication sign */
  .rate { width: 52px; font-family: system-ui, sans-serif; font-size: 14px; font-weight: 700; }
</style>
