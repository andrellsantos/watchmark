// What to write for a mark or unmark, and the one entry point for edits (WR-1 to WR-5, WR-7). Pure: no Chrome or DOM APIs.
import { applyPatches, formatLine, splitText, type Doc } from './lines';
import { normalizeTitle } from './match';
import { FENCE, HEADING, lineStatus, parseList } from './parse';
import type { Ctx, EditAction, EditResult, ParsedLine, Patch, Video } from './types';

const BOX = /^(\s*[-*+]\s+\[)[ xX](\])/;

const counts = (l: ParsedLine, ctx: Ctx) => lineStatus(l, ctx.rule, ctx.section) === 'seen';
const flip = (l: ParsedLine, to: 'x' | ' '): Patch =>
  ({ op: 'replace', at: l.index, from: l.raw, to: l.raw.replace(BOX, `$1${to}$2`) });

// WR-2: where a new line goes with the `section` rule. Creates the heading at the end when it is missing.
function inSection(doc: Doc, name: string, line: string): Patch[] {
  const key = name.trim().toLowerCase();
  const heads: { at: number; name: string }[] = [];
  let fence = '';
  doc.lines.forEach(({ text }, at) => {
    const f = FENCE.exec(text)?.[1];
    if (fence) { if (f === fence) fence = ''; return; }
    if (f) { fence = f; return; }
    const h = HEADING.exec(text);
    if (h) heads.push({ at, name: (h[2] ?? '').trim().toLowerCase() });
  });
  const end = doc.lines.length;
  // shortcut: an empty section name has no heading to create, so the line goes at the end; the UI should not allow it.
  if (!key) return [{ op: 'insert', at: end, line }];
  const i = heads.findIndex(h => h.name === key);
  if (i < 0) return [{ op: 'insert', at: end, line: `## ${name.trim().replace(/\r\n|\r|\n/g, ' ')}` }, { op: 'insert', at: end + 1, line }];
  let at = heads[i].at + 1;
  for (let n = at; n < (heads[i + 1]?.at ?? end); n++) if (doc.lines[n].text.trim()) at = n + 1;
  return [{ op: 'insert', at, line }];
}

/** WR-1 to WR-3. No patch when the ID already counts under the rule. */
export function planMark(text: string, v: Video & { id: string }, ctx: Ctx): Patch[] {
  const same = parseList(text).filter(l => l.id === v.id);
  if (same.some(l => counts(l, ctx))) return [];
  const open = ctx.rule === 'checked' ? same.find(l => l.listItem && l.checked === false) : undefined;
  if (open) return [flip(open, 'x')];
  const doc = splitText(text);
  const line = formatLine(v);
  return ctx.rule === 'section' ? inSection(doc, ctx.section, line) : [{ op: 'insert', at: doc.lines.length, line }];
}

/** WR-4. The lines with the ID, or when none has it, the counted lines with the same title. */
export function planUnmark(text: string, v: Video, ctx: Ctx): Patch[] | { error: 'other-text' } {
  const lines = parseList(text);
  let targets = v.id === null ? [] : lines.filter(l => l.id === v.id);
  if (!targets.length) {
    const t = normalizeTitle(v.title);
    targets = t ? lines.filter(l => counts(l, ctx) && normalizeTitle(l.title) === t) : [];
  }
  targets = targets.filter(l => counts(l, ctx));
  if (ctx.rule === 'checked') return targets.map(l => flip(l, ' '));
  if (targets.some(l => !l.onlyVideo)) return { error: 'other-text' };
  // From the bottom up, so each `at` is still right after the deletes before it.
  // Simulate the deletes so each patch records the EOLs that undo needs: its own, and the previous line's when this delete clears it.
  const own = splitText(text).lines;
  const cur = own.map(l => ({ ...l }));
  return targets.reverse().map((l): Patch => {
    const i = l.index;
    const prevEol = cur[i].eol === '' && i > 0 ? cur[i - 1].eol : '';
    if (cur[i].eol === '' && i > 0) cur[i - 1].eol = '';
    cur.splice(i, 1);
    return { op: 'delete', at: i, line: l.raw, eol: own[i].eol, ...(prevEol ? { prevEol } : {}) };
  });
}

/** The only entry point for edits. Undo sends `{ kind: 'patches', patches: invert(previous) }`. */
export function editText(text: string, action: EditAction): EditResult {
  let patches: Patch[];
  if (action.kind === 'patches') patches = action.patches;
  else if (action.kind === 'mark') patches = action.video.id === null ? [] : planMark(text, { ...action.video, id: action.video.id }, action.ctx);
  else {
    const p = planUnmark(text, action.video, action.ctx);
    if ('error' in p) return p;
    patches = p;
  }
  if (!patches.length) return { text, patches };
  const out = applyPatches(text, patches);
  return out === null ? { error: 'conflict' } : { text: out, patches };
}
