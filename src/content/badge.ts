// The "Seen" badge (§8.2, SA-3 to SA-5): a <watchmark-badge> whose content lives in an open shadow root (SP-3).
// The page (D-09) and the Appearance preview use the same function.
import type { Corner, Settings } from '../core/types';
import { badgeLabel } from '../core/i18n';

const CSS = `
.badge { display: inline-flex; align-items: center; gap: 6px; padding: 7px 13px 7px 10px; border-radius: 9px; background: var(--bg); color: #15180E;
  font: 800 16px/1 "Schibsted Grotesk", system-ui, sans-serif; white-space: nowrap; }
.badge[data-icon-only] { padding: 7px 10px; }
.badge[data-small] { transform: scale(0.75); }
svg { display: block; width: 16px; height: 16px; }
`;

const EDGES: Record<Corner, [string, string]> = { tl: ['top', 'left'], tr: ['top', 'right'], bl: ['bottom', 'left'], br: ['bottom', 'right'] };

function checkIcon(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  for (const [k, v] of Object.entries({ d: 'M2.5 8.5l3.8 3.8L13.5 4.5', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) path.setAttribute(k, v);
  svg.append(path);
  return svg;
}

/** Fills `host` (a `<watchmark-badge>`). `small` scales the badge to 75% for compact cards. Safe to call again. */
export function renderBadge(host: HTMLElement, s: Settings, small: boolean): void {
  const [v, h] = EDGES[s.badgeCorner];
  // PG-3: the badge never takes a click or the hover preview. 12px from the corner (§8.2).
  // The two unused sides are auto, so a YouTube `inset: 0` rule on thumbnail children cannot stretch the badge.
  const sides = { top: 'auto', right: 'auto', bottom: 'auto', left: 'auto', [v]: '12px', [h]: '12px' };
  host.style.cssText = `position: absolute; z-index: 2; pointer-events: none; top: ${sides.top}; right: ${sides.right}; bottom: ${sides.bottom}; left: ${sides.left};`;

  host.lang = s.language; // LG-3
  const badge = document.createElement('span');
  badge.className = 'badge';
  badge.style.setProperty('--bg', s.badgeColor);
  badge.style.transformOrigin = `${v} ${h}`;
  if (small) badge.setAttribute('data-small', '');
  badge.append(checkIcon());
  const { text, name } = badgeLabel(s); // SA-8: null is the language's default
  if (text) {
    const label = document.createElement('span');
    label.className = 'label';
    label.textContent = text; // SP-2: text, never markup
    badge.append(label);
  } else {
    badge.setAttribute('data-icon-only', '');
    badge.setAttribute('role', 'img');
    badge.setAttribute('aria-label', name);
  }

  const style = document.createElement('style');
  style.textContent = CSS;
  (host.shadowRoot ?? host.attachShadow({ mode: 'open' })).replaceChildren(style, badge);
}
