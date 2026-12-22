// Markdown list parser and line status (MD-1 to MD-8, §2.2, §2.3). Pure: no Chrome or DOM APIs.
import { findVideoLinks } from './ids';
import type { LineStatus, ParsedLine, Rule } from './types';

// [\s\S] instead of `.`: a lone CR must stay inside the line (MD-1).
export const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+([\s\S]*?))?(?:[ \t]+#+)?[ \t]*$/;
export const FENCE = /^ {0,3}(```|~~~)/;
const ITEM = /^(\s*)([-*+])\s+(?:\[( |x|X)\]\s+)?([\s\S]*)$/;
const EDGE = /^[\s\-–—:|]+|[\s\-–—:|]+$/g;

// Maps the index of each `]` to the index of its `[`, skipping escapes. One pass, so it is linear.
function bracketPairs(s: string): Map<number, number> {
  const stack: number[] = [];
  const pairs = new Map<number, number>();
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\') i++;
    else if (c === '[') stack.push(i);
    else if (c === ']' && stack.length) pairs.set(i, stack.pop()!);
  }
  return pairs;
}

// The `[text](` before the line's first video link: the text, and where the whole link starts and ends.
function markdownLink(rest: string, start: number, end: number): { text: string; from: number; to: number } | null {
  let p = start - 1;
  if (rest[p] === '<') p--;
  if (rest[p] !== '(' || rest[p - 1] !== ']') return null;
  const open = bracketPairs(rest).get(p - 1);
  if (open === undefined) return null;
  const close = rest.indexOf(')', end);
  return {
    text: rest.slice(open + 1, p - 1).replace(/\\([\\[\]])/g, '$1'),
    from: open,
    to: close < 0 ? rest.length : close + 1,
  };
}

function parseRest(rest: string, listItem: boolean): { id: string | null; title: string; onlyVideo: boolean } {
  const links = findVideoLinks(rest);
  const first = links[0];
  if (!first) return { id: null, title: rest.replace(EDGE, ''), onlyVideo: false };
  const md = markdownLink(rest, first.start, first.end);
  const before = rest.slice(0, first.start).replace(EDGE, '');
  const after = rest.slice(first.end).replace(EDGE, '');
  const title = md?.text.trim() || (before + ' ' + after).replace(EDGE, '');
  // Unmarking deletes a line only when it holds nothing but this video, so be strict: with a
  // Markdown link nothing may sit outside it; with a bare URL the text may sit on one side only.
  const onlyVideo = listItem && links.length === 1 &&
    (md ? !(rest.slice(0, md.from) + rest.slice(md.to)).trim() : !(before && after));
  return { id: first.id, title, onlyVideo };
}

export function parseList(text: string): ParsedLine[] {
  const out: ParsedLine[] = [];
  let section = '';
  let fence = '';
  text.replace(/^\uFEFF/, '').split(/\r?\n/).forEach((raw, index) => {
    const f = FENCE.exec(raw)?.[1];
    if (fence) { if (f === fence) fence = ''; return; }
    if (f) { fence = f; return; }
    const h = HEADING.exec(raw);
    if (h) { section = (h[2] ?? '').trim(); return; }
    if (!raw.trim()) return;
    const m = ITEM.exec(raw);
    const rest = m ? m[4] : raw;
    const checked = m && m[3] ? m[3] !== ' ' : null;
    out.push({ index, raw, section, listItem: !!m, checked, ...parseRest(rest, !!m) });
  });
  return out;
}

export function lineStatus(line: ParsedLine, rule: Rule, section: string): LineStatus {
  if (!line.id) return 'no-link';
  const name = section.trim().toLowerCase();
  const counts = rule === 'any' ||
    (rule === 'checked' ? line.checked === true : name !== '' && line.section.toLowerCase() === name);
  return counts ? 'seen' : 'not-counted';
}
