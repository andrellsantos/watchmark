// The toast (TS-1 to TS-3): one <watchmark-toast> on document.body, with its content in an open shadow root (SP-3).
// The host and its role=status box stay while marking is on and only the box's children change: a live region is announced
// reliably when its content changes, not when it arrives with its content.
import type { Language } from '../core/i18n';

const TAG = 'watchmark-toast';
const SHOW_MS = 6000; // [Proposed] TS-2

const CSS = `
.status { position: fixed; left: 24px; bottom: 24px; z-index: 2147483000; }
.toast { display: flex; align-items: center; gap: 22px; max-width: min(520px, calc(100vw - 48px));
  padding: 14px 20px; border-radius: 12px; background: #15180E; color: #F4F7EA; box-shadow: 0 6px 24px rgba(0, 0, 0, 0.35);
  font: 600 15px/1.3 "Schibsted Grotesk", system-ui, sans-serif; }
.undo { padding: 6px 4px; border: 0; background: none; color: #C8F04A; font: inherit; font-weight: 800; cursor: pointer; }
.undo:focus-visible { outline: 3px solid #F4F7EA; outline-offset: 2px; border-radius: 6px; }
.undo:disabled { opacity: 0.6; cursor: default; }
`;

/** What `showToast` returns: pass it to `closeToast` to close only that toast, if it is still the one on the page. */
export type ToastHandle = object;

let box: HTMLElement | null = null;
let current: ToastHandle | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let left = SHOW_MS;
let since = 0;
let holds = 0; // 1 while the pointer is over the toast, +1 while focus is inside: the timer runs only at 0
let frame = 0;

const resume = () => { since = Date.now(); timer = setTimeout(() => closeToast(), left); };
const pause = () => { clearTimeout(timer); left -= Date.now() - since; };

/** Empties the toast (the host stays). With a handle: only when that toast is still the current one. */
export function closeToast(handle?: ToastHandle): void {
  if (handle && handle !== current) return;
  clearTimeout(timer);
  cancelAnimationFrame(frame);
  current = null;
  box?.replaceChildren();
}

/** AC-10, PG-6: takes the toast off the page, host included. */
export function hideToast(): void {
  closeToast();
  document.querySelectorAll(TAG).forEach((t) => t.remove());
  box = null;
}

function create(): HTMLElement {
  const host = document.createElement(TAG);
  box = document.createElement('div');
  box.className = 'status';
  box.setAttribute('role', 'status');
  const style = document.createElement('style');
  style.textContent = CSS;
  host.attachShadow({ mode: 'open' }).append(style, box);
  const hold = (d: number) => () => { if (d < 0 && !holds) return; if (holds === 0) pause(); holds += d; if (holds === 0) resume(); };
  box.addEventListener('mouseenter', hold(1));
  box.addEventListener('mouseleave', hold(-1));
  box.addEventListener('focusin', hold(1));
  box.addEventListener('focusout', hold(-1));
  (document.body ?? document.documentElement).append(host);
  return host;
}

/** TS-1, TS-2: replaces the toast on the page. `text` is already translated; the file name in it is untrusted, so it goes in as text. */
export function showToast(o: { text: string; lang?: Language; undoLabel?: string; onUndo?: () => void }): ToastHandle {
  closeToast();
  const fresh = !box?.isConnected;
  if (fresh) create();
  if (o.lang) ((box!.getRootNode() as ShadowRoot).host as HTMLElement).lang = o.lang; // D-37: the host names the language of the text it holds now
  const me: ToastHandle = {};
  current = me;

  const pill = document.createElement('div');
  pill.className = 'toast';
  const text = document.createElement('span');
  text.textContent = o.text;
  pill.append(text);
  if (o.undoLabel && o.onUndo) {
    const undo = document.createElement('button');
    undo.type = 'button';
    undo.className = 'undo';
    undo.textContent = o.undoLabel;
    undo.addEventListener('click', () => { undo.disabled = true; o.onUndo!(); });
    pill.append(undo);
  }
  // A box that was just added is empty for one frame, so the first toast is a change to a live region and not its arrival.
  if (fresh) frame = requestAnimationFrame(() => { if (current === me) box!.replaceChildren(pill); });
  else box!.replaceChildren(pill);

  holds = 0;
  left = SHOW_MS;
  resume();
  return me;
}
