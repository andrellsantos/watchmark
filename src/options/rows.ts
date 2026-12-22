// SF-9: "How the extension read each line", as a virtual list. Only the visible rows are in the DOM.
import { lineStatus } from '../core/parse';
import type { LineStatus, ParsedLine, Rule } from '../core/types';
import { t } from '../shared/i18n';

export const ROW_HEIGHT = 45;
const FALLBACK_VIEWPORT = 450;
const PILL: Record<LineStatus, string> = { seen: 'statusSeen', 'not-counted': 'statusNotCounted', 'no-link': 'statusNoLink' };

/** The rows [start, end) to draw. `scrollTop` is clamped to the end of the list. */
export function visibleRange(scrollTop: number, viewport: number, rowHeight: number, count: number, overscan = 10): [start: number, end: number] {
  const top = Math.min(Math.max(0, scrollTop), Math.max(0, count * rowHeight - viewport));
  return [Math.max(0, Math.floor(top / rowHeight) - overscan), Math.min(count, Math.ceil((top + viewport) / rowHeight) + overscan)];
}

function row(line: ParsedLine, n: number, count: number, status: LineStatus): HTMLElement {
  const el = document.createElement('div');
  el.className = 'row';
  el.setAttribute('role', 'listitem');
  el.setAttribute('aria-posinset', String(n + 1));
  el.setAttribute('aria-setsize', String(count));
  el.style.top = `${n * ROW_HEIGHT}px`;
  const pill = document.createElement('span');
  pill.className = `pill ${status}`;
  pill.textContent = t(PILL[status]);
  const title = document.createElement('span');
  title.className = 'title';
  title.textContent = line.title;
  title.title = line.title;
  const id = document.createElement('span');
  id.className = 'id mono';
  id.textContent = line.id ?? '—';
  el.append(pill, title, id);
  return el;
}

/** `host` is the scroll box. Returns the function that sets the lines and the rule, and draws. */
export function mountRows(host: HTMLElement): (lines: ParsedLine[], rule: Rule, section: string) => void {
  const spacer = document.createElement('div');
  spacer.className = 'rows-spacer';
  spacer.setAttribute('role', 'list');
  host.replaceChildren(spacer);
  let lines: ParsedLine[] = [];
  let rule: Rule = 'checked';
  let section = '';
  const draw = () => {
    const [a, b] = visibleRange(host.scrollTop, host.clientHeight || FALLBACK_VIEWPORT, ROW_HEIGHT, lines.length);
    spacer.style.height = `${lines.length * ROW_HEIGHT}px`;
    spacer.replaceChildren(...lines.slice(a, b).map((l, i) => row(l, a + i, lines.length, lineStatus(l, rule, section))));
  };
  host.addEventListener('scroll', draw);
  return (l, r, s) => { lines = l; rule = r; section = s; draw(); };
}
