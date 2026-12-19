<script lang="ts">
  // A small looping picture of one gesture, shown beside its description in
  // Settings > Gestures and in the app tour: a tiny verse card, a finger, and
  // what the gesture does.
  // Decorative only (aria-hidden); it stands still under prefers-reduced-motion.
  let { kind }: { kind: 'scroll' | 'swipe' | 'pills' | 'double' | 'long' | 'ai' | 'two' | 'nav' } = $props();
</script>

<div class="demo d-{kind}" aria-hidden="true">
  {#if kind === 'swipe' || kind === 'scroll'}
    <div class="track">
      <div class="pane"><div class="mini"><span class="num">{kind === 'swipe' ? 4 : 16}</span><i></i><i></i></div></div>
      <div class="pane"><div class="mini"><span class="num">{kind === 'swipe' ? 3 : 17}</span><i></i><i></i></div></div>
    </div>
    <span class="dot"></span>
  {:else}
    <div class="mini"><i></i><i></i><i></i></div>
    {#if kind === 'double'}
      <span class="ring"></span><span class="dot"></span>
      <span class="pop"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-7.500-4.700-9.500-9.300C1 8 3.200 4.500 6.800 4.500c2 0 3.800 1 5.200 2.800 1.400-1.800 3.200-2.800 5.200-2.800 3.600 0 5.800 3.500 4.300 7.200C19.500 16.300 12 21 12 21z" /></svg></span>
    {:else if kind === 'long'}
      <span class="ring"></span><span class="dot"></span>
      <div class="sheet"><b></b><b></b><b></b><b></b></div>
    {:else if kind === 'two'}
      <span class="dot a"></span><span class="dot b"></span>
      <span class="pop"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="M8.600 13.500l6.800 4M15.400 6.500l-6.800 4" /></svg></span>
    {:else if kind === 'pills'}
      <span class="tp a"></span><span class="tp b"></span>
      <div class="list"><i></i><i class="on"></i><i></i></div>
      <span class="dot"></span>
    {:else if kind === 'nav'}
      <div class="bar"><b></b><b class="l"></b><b class="l l2"></b><b class="l l3"></b><b></b></div>
    {:else}
      <span class="btn"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.400 7.600L22 12l-7.600 2.400L12 22l-2.400-7.600L2 12l7.600-2.400z" /></svg></span>
      <span class="dot"></span>
    {/if}
  {/if}
</div>

<style>
  .demo { position: relative; flex: none; width: 76px; height: 76px; border-radius: 14px; background: var(--accent-soft); overflow: hidden; }
  .mini { position: absolute; inset: 9px 11px; border-radius: 8px; background: var(--bg-elev); box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1); padding: 11px 8px 0; display: flex; flex-direction: column; align-items: center; gap: 5px; }
  .mini i { display: block; height: 4px; border-radius: 2px; background: var(--line); width: 100%; }
  .mini i:nth-of-type(2) { width: 80%; }
  .mini i:nth-of-type(3) { width: 55%; }
  .dot, .ring { position: absolute; left: 50%; top: 50%; width: 18px; height: 18px; margin: -9px 0 0 -9px; border-radius: 50%; opacity: 0; }
  .dot { background: var(--accent); }
  .ring { border: 2px solid var(--accent); }
  .pop { position: absolute; display: grid; place-items: center; }
  .pop svg { width: 100%; height: 100%; }

  /* double-tap: two taps, a heart */
  .d-double .dot { animation: tap2 3.2s infinite; }
  .d-double .ring { animation: ripple2 3.2s infinite; }
  .d-double .pop { right: 7px; top: 6px; width: 24px; height: 24px; color: var(--heart); animation: pop 3.2s infinite; }
  @keyframes tap2 { 0%, 8% { opacity: 0; transform: scale(1.3); } 14% { opacity: 0.85; transform: scale(1); } 20% { transform: scale(0.7); } 26% { transform: scale(1); } 32% { transform: scale(0.7); } 38% { opacity: 0.85; transform: scale(1); } 48%, 100% { opacity: 0; transform: scale(1.3); } }
  @keyframes ripple2 { 0%, 19% { opacity: 0; transform: scale(1); } 20% { opacity: 0.6; transform: scale(1); } 30% { opacity: 0; transform: scale(2.4); } 31% { opacity: 0; transform: scale(1); } 32% { opacity: 0.6; transform: scale(1); } 44%, 100% { opacity: 0; transform: scale(2.4); } }
  @keyframes pop { 0%, 34% { transform: scale(0); } 44% { transform: scale(1.3); } 50%, 84% { transform: scale(1); opacity: 1; } 94%, 100% { transform: scale(1); opacity: 0; } }

  /* long-press: hold, the menu slides up */
  .d-long .dot { animation: hold 3.6s infinite; }
  .d-long .ring { animation: holdring 3.6s infinite; }
  .sheet { position: absolute; left: 6px; right: 6px; bottom: 0; height: 34px; border-radius: 9px 9px 0 0; background: var(--accent); display: flex; align-items: center; justify-content: space-evenly; animation: sheet 3.6s infinite; }
  .sheet b { width: 9px; height: 9px; border-radius: 3px; background: var(--accent-fg); opacity: 0.9; }
  @keyframes hold { 0%, 6% { opacity: 0; transform: scale(1.3); } 12% { opacity: 0.85; transform: scale(1); } 16%, 50% { opacity: 0.85; transform: scale(0.75); } 58%, 100% { opacity: 0; transform: scale(1.2); } }
  @keyframes holdring { 0%, 15% { opacity: 0; transform: scale(1); } 16% { opacity: 0.7; transform: scale(1); } 50% { opacity: 0.25; transform: scale(2.6); } 56%, 100% { opacity: 0; transform: scale(2.6); } }
  @keyframes sheet { 0%, 50% { transform: translateY(100%); } 60%, 88% { transform: translateY(0); } 98%, 100% { transform: translateY(100%); } }

  /* swipe right: the next chapter slides in */
  .track { position: absolute; inset: 0; display: flex; }
  .pane { position: relative; flex: none; }
  .d-swipe .track { width: 200%; transform: translateX(-50%); animation: slide 3.4s infinite; }
  .d-swipe .pane { width: 50%; height: 100%; }
  .num { font-size: 15px; font-weight: 700; line-height: 1; color: var(--fg); margin-bottom: 1px; }
  .d-swipe .mini, .d-scroll .mini { padding-top: 8px; }
  .d-swipe .dot { animation: drag 3.4s infinite; }
  @keyframes slide { 0%, 22% { transform: translateX(-50%); } 48%, 88% { transform: translateX(0); } 100% { transform: translateX(-50%); } }
  @keyframes drag { 0%, 10% { opacity: 0; transform: translateX(-20px) scale(1.3); } 18% { opacity: 0.85; transform: translateX(-20px) scale(0.8); } 46% { opacity: 0.85; transform: translateX(20px) scale(0.8); } 56%, 100% { opacity: 0; transform: translateX(20px) scale(1.2); } }

  /* slide up: the next verse comes in */
  .d-scroll .track { height: 200%; flex-direction: column; animation: slideup 3.4s infinite; }
  .d-scroll .pane { height: 50%; width: 100%; }
  .d-scroll .dot { animation: dragup 3.4s infinite; }
  @keyframes slideup { 0%, 22% { transform: translateY(0); } 48%, 88% { transform: translateY(-50%); } 100% { transform: translateY(0); } }
  @keyframes dragup { 0%, 10% { opacity: 0; transform: translateY(18px) scale(1.3); } 18% { opacity: 0.85; transform: translateY(18px) scale(0.8); } 46% { opacity: 0.85; transform: translateY(-18px) scale(0.8); } 56%, 100% { opacity: 0; transform: translateY(-18px) scale(1.2); } }

  /* the names on top: tap one, a list drops down */
  .tp { position: absolute; top: 9px; height: 11px; border-radius: 999px; background: var(--bg-elev); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12); }
  .tp.a { left: 9px; width: 24px; }
  .tp.b { left: 37px; width: 30px; }
  .d-pills .dot { top: 15px; left: 21px; }
  .list { position: absolute; left: 9px; right: 9px; top: 25px; border-radius: 8px; background: var(--bg-elev); box-shadow: 0 2px 6px rgba(0, 0, 0, 0.14); padding: 7px; display: flex; flex-direction: column; gap: 6px; transform-origin: top; animation: drop 3.2s infinite; }
  .list i { display: block; height: 4px; border-radius: 2px; background: var(--line); }
  .list i.on { background: var(--accent); }
  @keyframes drop { 0%, 30% { opacity: 0; transform: scaleY(0.3); } 40%, 86% { opacity: 1; transform: scaleY(1); } 96%, 100% { opacity: 0; transform: scaleY(0.3); } }

  /* the bottom bar: Plan, Saved and Search light up in turn */
  .d-nav .mini { inset: 8px 11px 24px; }
  .bar { position: absolute; left: 6px; right: 6px; bottom: 6px; height: 14px; display: flex; justify-content: space-between; align-items: center; padding: 0 3px; }
  .bar b { width: 9px; height: 9px; border-radius: 3px; background: var(--line); }
  .bar b.l { animation: lit 3.6s infinite; }
  .bar b.l2 { animation-delay: 1s; }
  .bar b.l3 { animation-delay: 2s; }
  @keyframes lit { 0%, 4% { background: var(--line); transform: scale(1); } 8%, 26% { background: var(--accent); transform: scale(1.35); } 32%, 100% { background: var(--line); transform: scale(1); } }

  /* two fingers: one tap, share */
  .d-two .dot, .d-ai .dot, .d-pills .dot { animation: tap1 3.2s infinite; }
  .d-two .dot.a { margin-left: -20px; }
  .d-two .dot.b { margin-left: 2px; margin-top: -15px; }
  .d-two .pop { right: 6px; top: 6px; width: 26px; height: 26px; border-radius: 50%; background: var(--bg-elev); color: var(--fg); box-shadow: inset 0 0 0 1.5px var(--line), 0 1px 3px rgba(0, 0, 0, 0.15); padding: 5px; animation: pop 3.2s infinite; }
  @keyframes tap1 { 0%, 10% { opacity: 0; transform: scale(1.3); } 18% { opacity: 0.85; transform: scale(1); } 26% { transform: scale(0.7); } 34% { opacity: 0.85; transform: scale(1); } 46%, 100% { opacity: 0; transform: scale(1.3); } }

  /* explain: tap the button under the verse, a word lights up */
  .d-ai .mini { inset: 7px 11px 26px; padding-top: 9px; }
  .d-ai .mini i:nth-of-type(2) { position: relative; width: 100%; }
  .d-ai .mini i:nth-of-type(2)::after { content: ''; position: absolute; left: 34%; width: 38%; top: -1px; bottom: -1px; border-radius: 2px; background: #f2c230; opacity: 0; animation: word 3.4s infinite; }
  .btn { position: absolute; left: 50%; bottom: 6px; width: 40px; height: 16px; margin-left: -20px; border-radius: 999px; background: var(--accent); color: var(--accent-fg); display: grid; place-items: center; animation: press 3.4s infinite; }
  .btn svg { width: 10px; height: 10px; }
  .d-ai .dot { top: auto; bottom: 5px; margin-top: 0; animation-duration: 3.4s; }
  @keyframes word { 0%, 30% { opacity: 0; } 40%, 86% { opacity: 1; } 96%, 100% { opacity: 0; } }
  @keyframes press { 0%, 22% { transform: scale(1); } 26% { transform: scale(0.88); } 34%, 100% { transform: scale(1); } }

  /* standing still: show what each gesture does, without the finger */
  @media (prefers-reduced-motion: reduce) {
    .demo :global(*), .d-ai .mini i:nth-of-type(2)::after { animation: none !important; }
    .d-swipe .track { transform: translateX(0); }
    .list { opacity: 1; }
    .d-ai .mini i:nth-of-type(2)::after { opacity: 1; }
  }
</style>
