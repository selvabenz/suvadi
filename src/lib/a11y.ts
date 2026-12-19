// Keyboard and screen-reader behaviour shared by the app's dialogs.

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A dialog that holds the focus: on opening, focus moves into it (unless
 * something inside already took it); Tab and Shift+Tab stay inside; on closing,
 * focus goes back to what opened it, so a keyboard or screen-reader user is
 * not dropped at the top of the page.
 */
export function modal(node: HTMLElement) {
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  if (!node.hasAttribute('tabindex')) node.tabIndex = -1;
  queueMicrotask(() => {
    if (node.isConnected && !node.contains(document.activeElement)) node.focus({ preventScroll: true });
  });
  const inside = () => Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0);
  function onKey(e: KeyboardEvent) {
    if (e.key !== 'Tab') return;
    const list = inside();
    const at = document.activeElement;
    if (!list.length) {
      e.preventDefault();
      return;
    }
    const first = list[0];
    const last = list[list.length - 1];
    if (e.shiftKey && (at === first || at === node)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (at === last || !node.contains(at))) {
      e.preventDefault();
      first.focus();
    }
  }
  node.addEventListener('keydown', onKey);
  return {
    destroy() {
      node.removeEventListener('keydown', onKey);
      // only when the focus would otherwise be lost with the dialog
      const at = document.activeElement;
      if (opener?.isConnected && (!at || at === document.body || node.contains(at))) opener.focus({ preventScroll: true });
    },
  };
}
