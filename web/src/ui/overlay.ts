/**
 * One stack for everything that covers the app (sheets, dialogs, settings,
 * onboarding): Escape, focus trap, focus return, and the single "is anything
 * open?" answer that the ad rule depends on.
 */
interface Entry {
  el: HTMLElement;
  /** Null = cannot be dismissed with Escape (onboarding). */
  onEscape: (() => void) | null;
  returnTo: HTMLElement | null;
}

const stack: Entry[] = [];
const listeners: Array<() => void> = [];
/** The layers under any overlay; inert while one is open. */
const base = (): NodeListOf<HTMLElement> => document.querySelectorAll('#app, #tabbar, #toast');

export function overlayOpen(): boolean {
  return stack.length > 0;
}

export function onOverlayChange(fn: () => void): void {
  listeners.push(fn);
}

function sync(): void {
  const top = stack[stack.length - 1];
  base().forEach((n) => n.toggleAttribute('inert', stack.length > 0));
  for (const e of stack) e.el.toggleAttribute('inert', e !== top);
  document.documentElement.classList.toggle('has-overlay', stack.length > 0);
  for (const fn of listeners) fn();
}

/** An overlay's dimmer is the .backdrop right before it in the markup. */
function setOpen(el: HTMLElement, open: boolean): void {
  el.classList.toggle('is-open', open);
  const before = el.previousElementSibling;
  if (before?.classList.contains('backdrop')) before.classList.toggle('is-open', open);
}

export function openOverlay(el: HTMLElement, onEscape: (() => void) | null, focus?: HTMLElement): void {
  if (stack.some((e) => e.el === el)) return;
  stack.push({ el, onEscape, returnTo: document.activeElement as HTMLElement | null });
  setOpen(el, true);
  sync();
  (focus ?? el).focus({ preventScroll: true });
}

export function closeOverlay(el: HTMLElement): void {
  const i = stack.findIndex((e) => e.el === el);
  if (i < 0) return;
  const [entry] = stack.splice(i, 1);
  setOpen(el, false);
  el.removeAttribute('inert');
  sync();
  if (entry.returnTo?.isConnected) entry.returnTo.focus({ preventScroll: true });
}

window.addEventListener('keydown', (e) => {
  const top = stack[stack.length - 1];
  if (!top) return;
  if (e.key === 'Escape') {
    top.onEscape?.();
    return;
  }
  if (e.key !== 'Tab') return;
  // `inert` needs Safari 15.5; this trap covers 15.0–15.4 and keeps Tab off the browser chrome.
  const items = [...top.el.querySelectorAll<HTMLElement>('button, input, [tabindex="0"]')].filter(
    (n) => n.offsetParent !== null && !(n as HTMLButtonElement).disabled,
  );
  if (items.length === 0) return;
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (active === first || !top.el.contains(active))) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (active === last || !top.el.contains(active))) {
    e.preventDefault();
    first.focus();
  }
});
