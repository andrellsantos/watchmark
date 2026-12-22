// Line model and patches that keep every byte of the file (WR-5, WR-7, D-07). Pure: no Chrome or DOM APIs.
import type { Patch } from './types';

export interface Doc { bom: string; lines: { text: string; eol: string }[] }

/** Each line keeps its own EOL, so mixed files round-trip. A lone CR stays inside its line. joinText(splitText(t)) === t. */
export function splitText(text: string): Doc {
  const bom = text.startsWith('\uFEFF') ? '\uFEFF' : '';
  const body = text.slice(bom.length);
  const lines: Doc['lines'] = [];
  let from = 0;
  for (const m of body.matchAll(/\r?\n/g)) {
    lines.push({ text: body.slice(from, m.index), eol: m[0] });
    from = m.index + m[0].length;
  }
  if (from < body.length) lines.push({ text: body.slice(from), eol: '' });
  return { bom, lines };
}

export function joinText(doc: Doc): string {
  return doc.bom + doc.lines.map(l => l.text + l.eol).join('');
}

/** The first EOL in the file, or LF when there is none. */
export function dominantEol(doc: Doc): '\n' | '\r\n' {
  return (doc.lines.find(l => l.eol)?.eol as '\n' | '\r\n' | undefined) ?? '\n';
}

/** WR-1: a new seen line. */
export function formatLine(v: { id: string; title: string }): string {
  const title = v.title.replace(/[\\[\]]/g, '\\$&').replace(/\r\n|\r|\n/g, ' ');
  return `- [x] [${title}](https://www.youtube.com/watch?v=${v.id})`;
}

// The line at `at` if its text is `text`, else the nearest line with exactly that text, else -1.
function find(doc: Doc, at: number, text: string): number {
  const n = doc.lines.length;
  at = Math.min(Math.max(at, 0), n - 1); // far-off `at` still finds the nearest line
  for (let d = 0; d < n; d++) {
    for (const i of [at - d, at + d]) if (i >= 0 && i < n && doc.lines[i].text === text) return i;
  }
  return -1;
}

/** Applies the patches in order. Returns null when a target line is gone (conflict). */
export function applyPatches(text: string, patches: Patch[]): string | null {
  const doc = splitText(text);
  const { lines } = doc;
  for (const p of patches) {
    if (p.op === 'insert') {
      const at = Math.min(Math.max(p.at, 0), lines.length);
      const last = lines[lines.length - 1];
      const dominant = dominantEol(doc);
      let eol: string = p.eol || dominant; // a recorded EOL (undo of a delete) wins; a mid-file line always ends with one
      if (at === lines.length) {
        eol = p.eol ?? dominant; // at the end, a recorded empty EOL means "no final newline"
        if (!last) eol = p.eol ?? '';
        else if (last.eol === '') { last.eol = p.prevEol || dominant; eol = p.eol ?? ''; }
      }
      lines.splice(at, 0, { text: p.line, eol });
      continue;
    }
    const i = find(doc, p.at, p.op === 'replace' ? p.from : p.line);
    if (i < 0) return null;
    if (p.op === 'replace') lines[i].text = p.to;
    else {
      // shortcut: a hand-made delete patch has no `prevEol` (planUnmark records it), so its undo gives the previous line the dominant EOL.
      const [gone] = lines.splice(i, 1);
      if (gone.eol === '' && lines.length) lines[lines.length - 1].eol = '';
    }
  }
  return joinText(doc);
}

/** WR-7: the patches that reverse these ones, in reverse order. */
export function invert(patches: Patch[]): Patch[] {
  return patches.map((p): Patch =>
    p.op === 'replace' ? { op: 'replace', at: p.at, from: p.to, to: p.from }
      : { op: p.op === 'delete' ? 'insert' : 'delete', at: p.at, line: p.line, ...(p.eol === undefined ? {} : { eol: p.eol }), ...(p.prevEol === undefined ? {} : { prevEol: p.prevEol }) }).reverse();
}
