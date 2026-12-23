// SF-12: the video list, as a virtual list. Only the visible rows are in the DOM.
import { lineStatus } from '../core/parse';
import { t, type Key, type Language } from '../core/i18n';
import type { LineStatus, ParsedLine, Rule } from '../core/types';

export const ROW_HEIGHT = 45;
const FALLBACK_VIEWPORT = 450;
const PILL: Record<LineStatus, Key> = { seen: 'statusSeen', 'not-counted': 'statusNotCounted', 'no-link': 'statusNoLink' };

/** The rows [start, end) to draw. `scrollTop` is clamped to the end of the list. */
export function visibleRange(scrollTop: number, viewport: number, rowHeight: number, count: number, overscan = 10): [start: number, end: number] {
  const top = Math.min(Math.max(0, scrollTop), Math.max(0, count * rowHeight - viewport));
  return [Math.max(0, Math.floor(top / rowHeight) - overscan), Math.min(count, Math.ceil((top + viewport) / rowHeight) + overscan)];
}

function row(line: ParsedLine, n: number, count: number, status: LineStatus, lang: Language): HTMLElement {
  const el = document.createElement('div');
  el.className = 'row';
  el.setAttribute('role', 'listitem');
  el.setAttribute('aria-posinset', String(n + 1));
  el.setAttribute('aria-setsize', String(count));
  el.style.top = `${n * ROW_HEIGHT}px`;
  const pill = document.createElement('span');
  pill.className = `pill ${status}`;
  pill.textContent = t(lang, PILL[status]);
  const title = document.createElement('span');
  title.className = 'title';
  if (line.title) { title.textContent = line.title; title.title = line.title; } // SP-2
  else { title.textContent = t(lang, 'noTitle'); title.classList.add('muted'); } // not a status (SF-12)
  const id = document.createElement('span');
  id.className = 'id mono';
  id.textContent = line.id ?? '—';
  el.append(pill, title, id);
  return el;
}

/** `host` is the scroll box. Returns the function that sets the lines, the rule and the language, and draws. */
export function mountRows(host: HTMLElement): (lines: ParsedLine[], rule: Rule, section: string, lang: Language) => void {
  const spacer = document.createElement('div');
  spacer.className = 'rows-spacer';
  spacer.setAttribute('role', 'list');
  host.replaceChildren(spacer);
  let lines: ParsedLine[] = [];
  let rule: Rule = 'checked';
  let section = '';
  let lang: Language = 'en-US';
  const draw = () => {
    const [a, b] = visibleRange(host.scrollTop, host.clientHeight || FALLBACK_VIEWPORT, ROW_HEIGHT, lines.length);
    spacer.style.height = `${lines.length * ROW_HEIGHT}px`;
    spacer.replaceChildren(...lines.slice(a, b).map((l, i) => row(l, a + i, lines.length, lineStatus(l, rule, section), lang)));
  };
  host.addEventListener('scroll', draw);
  return (l, r, s, g) => { lines = l; rule = r; section = s; lang = g; draw(); };
}
