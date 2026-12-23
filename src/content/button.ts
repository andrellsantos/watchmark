// The mark button on a card (BT-1 to BT-5): a <watchmark-button> whose real <button> lives in an open shadow root (SP-3).
// It knows nothing about videos: the caller passes the state and a click handler, and re-reads the card when it is clicked (YT-2).
import { t, type Language } from '../core/i18n';
import type { CardInfo } from './cards';
import { MENU } from './selectors';

const TAG = 'watchmark-button';
const SIZE = 44; // BT-1, px
const EVENTS = ['click', 'mousedown', 'pointerdown', 'touchstart'];

// Light-theme colors (§8.1). The dark theme sets the --wm-* variables from the page stylesheet ([Proposed] §11).
const CSS = `
:host { --lime-soft: #DDF58F; display: inline-flex; flex: none; align-self: flex-start; margin: 0 4px; }
:host([data-compact]) { position: absolute; bottom: 8px; left: 8px; z-index: 2; margin: 0; }
.btn { box-sizing: border-box; width: ${SIZE}px; height: ${SIZE}px; padding: 0; display: grid; place-items: center; cursor: pointer;
  border: 1px solid var(--wm-border, #D8DACF); border-radius: 12px; background: var(--wm-bg, transparent); color: var(--wm-check, #85896F); }
.btn[aria-pressed="true"] { background: var(--lime-soft); border-color: var(--lime-soft); color: #15180E; }
.btn:focus-visible { outline: 3px solid var(--wm-ring, #15180E); outline-offset: 2px; }
:host([data-compact]) .btn { width: 32px; height: 32px; border-radius: 9px; border-color: #6E7657; background: rgba(21, 24, 14, 0.8); color: #F4F7EA; }
:host([data-compact]) .btn[aria-pressed="true"] { background: var(--lime-soft); border-color: var(--lime-soft); color: #15180E; }
:host([data-compact]) .btn:focus-visible { outline-color: #F4F7EA; }
svg { display: block; width: 20px; height: 20px; }
`;

const handlers = new WeakMap<Element, (host: Element) => void>(); // the latest onToggle of each host
const measured = new WeakSet<Element>(); // hosts whose place by the menu is settled

type Box = { top: number; bottom: number; left: number; right: number; width: number };

/** BT-5: YouTube may lay the menu's container out of the flow (absolute at the top right). The host then goes 4 px below it, centered under it:
 *  margin-top and margin-inline-end for a host that ends the row. Null when the container is in the flow or not laid out yet (width 0).
 *  `rtl` mirrors the side: the row's inline end is then its left edge. */
export function belowMenu(position: string, menu: Box, row: { top: number; left: number; right: number; rtl: boolean }, hostWidth: number): { top: number; end: number } | null {
  if ((position !== 'absolute' && position !== 'fixed') || !(menu.width > 0)) return null;
  const center = (menu.left + menu.right) / 2;
  const end = (row.rtl ? center - row.left : row.right - center) - hostWidth / 2;
  return { top: Math.round(menu.bottom - row.top + 4), end: Math.max(0, Math.round(end)) };
}

function checkIcon(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  for (const [k, v] of Object.entries({ d: 'M2.5 8.5l3.8 3.8L13.5 4.5', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) path.setAttribute(k, v);
  svg.append(path);
  return svg;
}

function create(): HTMLElement {
  const host = document.createElement(TAG);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn';
  btn.append(checkIcon());
  const style = document.createElement('style');
  style.textContent = CSS;
  host.attachShadow({ mode: 'open' }).append(style, btn);
  // BT-3: stopped in the capture phase on the host, so no bubble listener of the card or its link sees the event.
  for (const type of EVENTS) host.addEventListener(type, (e) => {
    if (type !== 'touchstart') e.preventDefault(); // D-23: a cancelled touchstart drops the tap, so `click` would never come
    e.stopPropagation();
    if (type === 'click') handlers.get(host)?.(host);
  }, true);
  // M5: on /watch YouTube's hotkeys (Space pauses) listen on the document. Only stopped, never prevented: the button must still activate.
  for (const type of ['keydown', 'keyup']) host.addEventListener(type, (e) => {
    if ((e as KeyboardEvent).key === ' ' || (e as KeyboardEvent).key === 'Enter') e.stopPropagation();
  });
  return host;
}

/** Puts `host` in its place on the card; returns false when the card has no place for it. Cheap when it is already there. */
function place(host: HTMLElement, card: Element, info: CardInfo): boolean {
  if (info.compact) { // BT-4: over the thumbnail, no room beside the menu
    if (!info.thumb) return false;
    if (host.parentElement !== info.thumb) info.thumb.append(host);
    host.style.removeProperty('margin-inline-end');
    host.style.removeProperty('margin-top');
    return true;
  }
  const menu = card.querySelector(MENU);
  if (menu) { // BT-1, BT-4, BT-5: next to the menu's container, so the menu is never covered
    let box: Element = menu;
    while (box.parentElement && box.parentElement !== card && !(info.titleEl && box.parentElement.contains(info.titleEl))) box = box.parentElement;
    const beside = host.parentElement === box.parentElement && (host.nextElementSibling === box || host.previousElementSibling === box);
    if (!beside) { box.before(host); measured.delete(host); }
    if (!measured.has(host)) { // read once per placing: layout reads inside a pass would force a layout for every card
      const position = getComputedStyle(box).position;
      const row = host.parentElement!;
      const r = row.getBoundingClientRect();
      const at = belowMenu(position, box.getBoundingClientRect(), { top: r.top, left: r.left, right: r.right, rtl: getComputedStyle(row).direction === 'rtl' }, SIZE);
      if (at) { // after the container, which is out of the flow: the title still wraps before the host
        if (host.previousElementSibling !== box) box.after(host);
        host.style.setProperty('margin-top', `${at.top}px`);
        host.style.setProperty('margin-inline-end', `${at.end}px`);
      } else {
        if (host.nextElementSibling !== box) box.before(host);
        host.style.removeProperty('margin-top');
        host.style.removeProperty('margin-inline-end');
      }
      if (at || position === 'static' || position === 'relative') measured.add(host); // width 0: not laid out yet, ask again
    }
    return true;
  }
  const block = info.titleEl?.parentElement; // UNVERIFIED fallback: after the title block
  if (!block) return false;
  if (host.previousElementSibling !== block) block.after(host);
  host.style.removeProperty('margin-inline-end');
  host.style.removeProperty('margin-top');
  return true;
}

/** Adds or updates the card's button. `pressed` is whether the video counts as seen; `lang` names it. */
export function ensureButton(card: Element, info: CardInfo, pressed: boolean, onToggle: (host: Element) => void, lang: Language): void {
  // A cloned card carries a host with no shadow root (cloneNode does not copy it): not ours to reuse.
  const found = [...card.querySelectorAll<HTMLElement>(TAG)];
  const host = found.find((h) => h.shadowRoot) ?? create();
  found.forEach((h) => { if (h !== host) h.remove(); });
  if (!place(host, card, info)) { host.remove(); return; }
  handlers.set(host, onToggle);
  host.lang = lang; // LG-3
  host.toggleAttribute('data-compact', info.compact);
  const btn = host.shadowRoot!.querySelector('button')!;
  btn.setAttribute('aria-pressed', String(pressed));
  btn.setAttribute('aria-label', t(lang, pressed ? 'btnUnmark' : 'btnMark')); // BT-2
}

export function removeButton(card: Element): void {
  card.querySelectorAll(TAG).forEach((h) => h.remove());
}
