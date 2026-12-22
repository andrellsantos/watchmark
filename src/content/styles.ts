// The one stylesheet injected into the YouTube page (D-09). Every rule starts with the mode on <html> and uses attribute selectors
// only, so it holds nothing for a page that is not marked. The badge itself is styled inside its shadow root (SP-3).
import { THUMB_BOX, THUMB_IMG, TITLE } from './selectors';

// D-14: the page loads the bundled fonts through web_accessible_resources.
const font = (family: string, weight: string, file: string) =>
  `@font-face { font-family: "${family}"; font-style: normal; font-weight: ${weight}; font-display: swap; src: url("${chrome.runtime.getURL(`fonts/${file}.woff2`)}") format("woff2"); }`;

const SEEN = '[data-wm="seen"]';
const DIM = 'html[data-wm-mode="dim"]';
const DARK = 'html[data-wm-mode="dim"][dark]'; // [Proposed] §11. UNVERIFIED: the captures are light only.

export function pageCss(): string {
  return [
    font('Schibsted Grotesk', '400 900', 'schibsted-grotesk-latin-wght-normal'),
    font('JetBrains Mono', '400', 'jetbrains-mono-latin-400-normal'),
    font('JetBrains Mono', '500', 'jetbrains-mono-latin-500-normal'),
    // PG-1, PG-4: the image only. The badge is a sibling of it and YouTube's progress bar is outside it.
    `${DIM} ${SEEN} :is(${THUMB_IMG}) { filter: grayscale(1); opacity: var(--wm-dim); }`,
    `${DIM} ${SEEN} :is(${TITLE}), ${DIM} ${SEEN} :is(${TITLE}) * { color: #5C6150; }`,
    `${DARK} ${SEEN} :is(${TITLE}), ${DARK} ${SEEN} :is(${TITLE}) * { color: #B2B8A2; }`,
    // PG-2: hidden, never removed.
    `html[data-wm-mode="hide"] ${SEEN} { display: none !important; }`,
    // The badge sits in the thumbnail box. Zero specificity: it only fills in when YouTube leaves the box unpositioned.
    `:where(html[data-wm-mode] ${SEEN} :is(${THUMB_BOX})) { position: relative; }`,
  ].join('\n');
}
