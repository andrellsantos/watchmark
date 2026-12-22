// The toast (TS-1 to TS-3): one <watchmark-toast> on document.body, with its content in an open shadow root (SP-3).
const TAG = 'watchmark-toast';
const SHOW_MS = 6000; // [Proposed] TS-2

const CSS = `
.toast { position: fixed; left: 24px; bottom: 24px; z-index: 2147483000; display: flex; align-items: center; gap: 22px; max-width: min(520px, calc(100vw - 48px));
  padding: 14px 20px; border-radius: 12px; background: #15180E; color: #F4F7EA; box-shadow: 0 6px 24px rgba(0, 0, 0, 0.35);
  font: 600 15px/1.3 "Schibsted Grotesk", system-ui, sans-serif; }
.undo { padding: 6px 4px; border: 0; background: none; color: #C8F04A; font: inherit; font-weight: 800; cursor: pointer; }
.undo:focus-visible { outline: 3px solid #F4F7EA; outline-offset: 2px; border-radius: 6px; }
.undo:disabled { opacity: 0.6; cursor: default; }
`;

let timer: ReturnType<typeof setTimeout> | undefined;
let left = SHOW_MS;
let since = 0;
let holds = 0; // 1 while the pointer is over the toast, +1 while focus is inside: the timer runs only at 0

const resume = () => { since = Date.now(); timer = setTimeout(hideToast, left); };
const pause = () => { clearTimeout(timer); left -= Date.now() - since; };

export function hideToast(): void {
  clearTimeout(timer);
  document.querySelectorAll(TAG).forEach((t) => t.remove());
}

/** TS-1, TS-2: replaces the toast on the page. `text` is already translated; the file name in it is untrusted, so it goes in as text. */
export function showToast(o: { text: string; undoLabel?: string; onUndo?: () => void }): void {
  hideToast();
  const host = document.createElement(TAG);
  const box = document.createElement('div');
  box.className = 'toast';
  box.setAttribute('role', 'status');
  const text = document.createElement('span');
  text.textContent = o.text;
  box.append(text);
  if (o.undoLabel && o.onUndo) {
    const undo = document.createElement('button');
    undo.type = 'button';
    undo.className = 'undo';
    undo.textContent = o.undoLabel;
    undo.addEventListener('click', () => { undo.disabled = true; o.onUndo!(); });
    box.append(undo);
  }
  const style = document.createElement('style');
  style.textContent = CSS;
  host.attachShadow({ mode: 'open' }).append(style, box);

  holds = 0;
  left = SHOW_MS;
  const hold = (d: number) => () => { if (d < 0 && !holds) return; if (holds === 0) pause(); holds += d; if (holds === 0) resume(); };
  box.addEventListener('mouseenter', hold(1));
  box.addEventListener('mouseleave', hold(-1));
  box.addEventListener('focusin', hold(1));
  box.addEventListener('focusout', hold(-1));
  (document.body ?? document.documentElement).append(host);
  resume();
}
