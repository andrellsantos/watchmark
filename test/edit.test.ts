import { describe, expect, it } from 'vitest';
import { applyPatches, dominantEol, formatLine, invert, joinText, splitText } from '../src/core/lines';
import { editText, planMark, planUnmark } from '../src/core/edit';
import { parseList } from '../src/core/parse';
import type { Ctx, Patch } from '../src/core/types';

const base = ['# Seen videos', '', '- [x] [A](https://youtu.be/sample_0001)', '- [ ] [B](https://youtu.be/sample_0002)'];
const variants = ['\n', '\r\n'].flatMap(eol => ['', '\uFEFF'].flatMap(bom => [true, false].map(fin => ({ eol, bom, fin }))));
const make = ({ eol, bom, fin }: { eol: string; bom: string; fin: boolean }) => bom + base.join(eol) + (fin ? eol : '');
const ctx: Ctx = { rule: 'checked', section: '' };
const LINE = '- [x] [Novo](https://www.youtube.com/watch?v=sample_0099)';
const markNew = { kind: 'mark', video: { id: 'sample_0099', title: 'Novo' }, ctx } as const;
const ok = (r: unknown) => r as { text: string; patches: Patch[] };

describe('lines: splitText / joinText', () => {
  it.each(['', '\uFEFF', '\n', '\r\n', 'a\rb', 'a\r\n\nb\r', '\uFEFF\n\uFEFFx', 'x\n\n', 'a\nb\r\nc', 'a\r\r\nb'])(
    'joinText(splitText(t)) is t for %j',
    t => expect(joinText(splitText(t))).toBe(t),
  );
  it('keeps each line EOL, a lone CR inside a line, and an empty last EOL without a final newline', () => {
    expect(splitText('\uFEFFa\rb\r\nc\nd')).toEqual({
      bom: '\uFEFF',
      lines: [{ text: 'a\rb', eol: '\r\n' }, { text: 'c', eol: '\n' }, { text: 'd', eol: '' }],
    });
  });
  it('dominantEol is the first EOL in the file, or LF when there is none', () => {
    expect(dominantEol(splitText('a\r\nb\n'))).toBe('\r\n');
    expect(dominantEol(splitText('a\nb\r\n'))).toBe('\n');
    expect(dominantEol(splitText('a'))).toBe('\n');
    expect(dominantEol(splitText(''))).toBe('\n');
  });
  it('indices match parseList (BOM stripped)', () => {
    const t = '\uFEFF# H\r\n\r\n- [x] [A](https://youtu.be/sample_0001)\n';
    const doc = splitText(t);
    const line = parseList(t)[0];
    expect(doc.lines[line.index].text).toBe(line.raw);
  });
});

describe('lines: formatLine', () => {
  it('escapes \\, [ and ] and turns each line break into one space', () => {
    expect(formatLine({ id: 'sample_0001', title: 'a [b] c\\d' })).toBe('- [x] [a \\[b\\] c\\\\d](https://www.youtube.com/watch?v=sample_0001)');
    expect(formatLine({ id: 'sample_0001', title: 'x\r\ny\nz\rw' })).toBe('- [x] [x y z w](https://www.youtube.com/watch?v=sample_0001)');
  });
});

describe('lines: applyPatches / invert', () => {
  it('replace and delete target line `at` when the text matches, else the nearest line with exactly that text', () => {
    expect(applyPatches('a\nb\nc', [{ op: 'replace', at: 1, from: 'b', to: 'B' }])).toBe('a\nB\nc');
    expect(applyPatches('x\na\nb\nc', [{ op: 'replace', at: 1, from: 'c', to: 'C' }])).toBe('x\na\nb\nC');
    expect(applyPatches('b\nx\nb\nx\nx', [{ op: 'delete', at: 3, line: 'b' }])).toBe('b\nx\nx\nx');
    expect(applyPatches('a\nb\nc', [{ op: 'delete', at: 99, line: 'a' }])).toBe('b\nc');
    expect(applyPatches('a\nb', [{ op: 'replace', at: 0, from: 'zz', to: 'y' }])).toBeNull();
    expect(applyPatches('a\nb', [{ op: 'delete', at: 0, line: 'zz' }])).toBeNull();
  });
  it('insert clamps `at`; the new line gets the dominant EOL', () => {
    expect(applyPatches('a\r\nb\r\n', [{ op: 'insert', at: 99, line: 'z' }])).toBe('a\r\nb\r\nz\r\n');
    expect(applyPatches('a\r\nb\r\n', [{ op: 'insert', at: -5, line: 'z' }])).toBe('z\r\na\r\nb\r\n');
    expect(applyPatches('a\r\nb', [{ op: 'insert', at: 1, line: 'z' }])).toBe('a\r\nz\r\nb');
  });
  it('inserting after a last line without EOL keeps "no final newline"; deleting that line restores it', () => {
    expect(applyPatches('a\nb', [{ op: 'insert', at: 2, line: 'z' }])).toBe('a\nb\nz');
    expect(applyPatches('a\nb\nz', [{ op: 'delete', at: 2, line: 'z' }])).toBe('a\nb');
  });
  it('patches apply in order, each `at` relative to the doc after the previous ones', () => {
    const p: Patch[] = [{ op: 'insert', at: 1, line: 'h' }, { op: 'insert', at: 2, line: 'l' }];
    expect(applyPatches('a\nb\n', p)).toBe('a\nh\nl\nb\n');
    expect(applyPatches('a\nh\nl\nb\n', invert(p))).toBe('a\nb\n');
  });
  it('invert reverses the order and swaps the operations', () => {
    expect(invert([
      { op: 'replace', at: 3, from: 'a', to: 'b' },
      { op: 'delete', at: 1, line: 'c' },
      { op: 'insert', at: 0, line: 'd' },
    ])).toEqual([
      { op: 'delete', at: 0, line: 'd' },
      { op: 'insert', at: 1, line: 'c' },
      { op: 'replace', at: 3, from: 'b', to: 'a' },
    ]);
  });
});

describe('editText: mark and unmark', () => {
  it.each(variants)('AC-5: mark then undo keeps every byte %o', v => {
    const t = make(v);
    const r = ok(editText(t, markNew));
    expect(r.text).toBe(v.fin ? t + LINE + v.eol : t + v.eol + LINE);
    expect(applyPatches(r.text, invert(r.patches))).toBe(t);
  });

  it.each(variants)('AC-5: unmark then undo keeps every byte %o', v => {
    const t = make(v);
    const r = ok(editText(t, { kind: 'unmark', video: { id: 'sample_0001', title: 'A' }, ctx }));
    expect(r.text).toBe(t.replace('- [x] [A]', '- [ ] [A]'));
    expect(r.patches).toHaveLength(1);
    expect(applyPatches(r.text, invert(r.patches))).toBe(t);
  });

  it('mixed EOLs keep their own EOL per line', () => {
    const t = '\uFEFFa\r\n- [x] [A](https://youtu.be/sample_0001)\n- [ ] [B](https://youtu.be/sample_0002)\r\nlast';
    const un = ok(editText(t, { kind: 'unmark', video: { id: 'sample_0001', title: 'A' }, ctx }));
    expect(un.text).toBe(t.replace('[x]', '[ ]'));
    const fl = ok(editText(t, { kind: 'mark', video: { id: 'sample_0002', title: 'B' }, ctx }));
    expect(fl.text).toBe(t.replace('[ ]', '[x]'));
    const add = ok(editText(t, markNew));
    expect(add.text).toBe(t + '\r\n' + LINE);
    expect(applyPatches(add.text, invert(add.patches))).toBe(t);
  });

  it('an empty file gets one line and no added final newline', () => {
    expect(ok(editText('', markNew)).text).toBe(LINE);
    const r = ok(editText('', markNew));
    expect(applyPatches(r.text, invert(r.patches))).toBe('');
  });

  it('a lone BOM stays in front of the new line', () => {
    expect(ok(editText('\uFEFF', markNew)).text).toBe('\uFEFF' + LINE);
  });

  it('WR-3: an ID present as [ ] is flipped, no new line, spacing kept', () => {
    const t = '- [x] [A](https://youtu.be/sample_0001)\n  *   [ ]   [B](https://youtu.be/sample_0002) tail\n';
    const r = ok(editText(t, { kind: 'mark', video: { id: 'sample_0002', title: 'B' }, ctx }));
    expect(r.text).toBe(t.replace('[ ]', '[x]'));
    expect(r.patches).toHaveLength(1);
    const X = ok(editText('- [ ] [B](https://youtu.be/sample_0002)\n- [X] [B](https://youtu.be/sample_0002)\n', { kind: 'mark', video: { id: 'sample_0002', title: 'B' }, ctx }));
    expect(X.patches).toEqual([]); // one line already counts
  });

  it('marking an already-seen video is a no-op', () => {
    const t = make(variants[0]);
    expect(editText(t, { kind: 'mark', video: { id: 'sample_0001', title: 'A' }, ctx })).toEqual({ text: t, patches: [] });
    expect(editText(t, { kind: 'mark', video: { id: 'sample_0002', title: 'B' }, ctx: { rule: 'any', section: '' } })).toEqual({ text: t, patches: [] });
  });

  it('WR-2: the section rule inserts at the end of the section; a missing section is created at the end', () => {
    const t = '# Seen\n## Watched\n- [x] [A](https://youtu.be/sample_0001)\n\n## Later\n- [ ] [B](https://youtu.be/sample_0002)\n';
    const sec: Ctx = { rule: 'section', section: ' watched ' };
    const r = ok(editText(t, { kind: 'mark', video: { id: 'sample_0099', title: 'Novo' }, ctx: sec }));
    expect(r.text).toBe('# Seen\n## Watched\n- [x] [A](https://youtu.be/sample_0001)\n' + LINE + '\n\n## Later\n- [ ] [B](https://youtu.be/sample_0002)\n');
    expect(applyPatches(r.text, invert(r.patches))).toBe(t);
    // the ID exists but outside the section: it does not count, so a line is added in the section
    const out = ok(editText(t, { kind: 'mark', video: { id: 'sample_0002', title: 'B' }, ctx: sec }));
    expect(out.text).toContain('sample_0001)\n- [x] [B](https://www.youtube.com/watch?v=sample_0002)\n\n## Later');
    // already in the section: no-op
    expect(ok(editText(t, { kind: 'mark', video: { id: 'sample_0001', title: 'A' }, ctx: sec })).patches).toEqual([]);
    // missing section: heading, then the line, at the end; no blank line
    const miss = ok(editText(t, { kind: 'mark', video: { id: 'sample_0099', title: 'Novo' }, ctx: { rule: 'section', section: ' Done ' } }));
    expect(miss.text).toBe(t + '## Done\n' + LINE + '\n');
    expect(applyPatches(miss.text, invert(miss.patches))).toBe(t);
    const noFin = t.trimEnd();
    const miss2 = ok(editText(noFin, { kind: 'mark', video: { id: 'sample_0099', title: 'Novo' }, ctx: { rule: 'section', section: 'Done' } }));
    expect(miss2.text).toBe(noFin + '\n## Done\n' + LINE);
    expect(applyPatches(miss2.text, invert(miss2.patches))).toBe(noFin);
  });

  it('WR-2: a section that has only its heading gets the line right after it; headings in fences are ignored', () => {
    const sec: Ctx = { rule: 'section', section: 'Seen' };
    const t = '## Seen\n\n## Other\n';
    expect(ok(editText(t, { kind: 'mark', video: { id: 'sample_0099', title: 'Novo' }, ctx: sec })).text).toBe('## Seen\n' + LINE + '\n\n## Other\n');
    const f = '```\n## Seen\n```\n';
    expect(ok(editText(f, { kind: 'mark', video: { id: 'sample_0099', title: 'Novo' }, ctx: sec })).text).toBe(f + '## Seen\n' + LINE + '\n');
  });

  it('WR-4: any/section delete a list item holding only that video', () => {
    const t = '## S\n- [x] [A](https://youtu.be/sample_0001)\n- [ ] [B](https://youtu.be/sample_0002)\n- [x] [A again](https://youtu.be/sample_0001)\n';
    for (const c of [{ rule: 'any', section: '' }, { rule: 'section', section: 'S' }] as Ctx[]) {
      const r = ok(editText(t, { kind: 'unmark', video: { id: 'sample_0001', title: 'A' }, ctx: c }));
      expect(r.text).toBe('## S\n- [ ] [B](https://youtu.be/sample_0002)\n');
      expect(applyPatches(r.text, invert(r.patches))).toBe(t);
    }
    // deleting the last line (no final newline) and undoing it keeps the bytes
    const nf = '- [ ] [B](https://youtu.be/sample_0002)\n- [x] [A](https://youtu.be/sample_0001)';
    const r = ok(editText(nf, { kind: 'unmark', video: { id: 'sample_0001', title: 'A' }, ctx: { rule: 'any', section: '' } }));
    expect(r.text).toBe('- [ ] [B](https://youtu.be/sample_0002)');
    expect(applyPatches(r.text, invert(r.patches))).toBe(nf);
  });

  it.each([
    ['the only line, with a final newline', '- [x] [A](https://youtu.be/sample_0001)\n', ''],
    ['the only line, without a final newline', '- [x] [A](https://youtu.be/sample_0001)', ''],
    ['a middle CRLF line in an LF file', 'a\n- [x] [A](https://youtu.be/sample_0001)\r\nb\n', 'a\nb\n'],
    ['a middle LF line in a CRLF file', 'a\r\n- [x] [A](https://youtu.be/sample_0001)\nb\r\n', 'a\r\nb\r\n'],
    ['CRLF, last line without a final newline', '# Seen videos\r\n- [x] [A](https://youtu.be/sample_0001)', '# Seen videos'],
    ['LF, last line without a final newline', '# Seen videos\n- [x] [A](https://youtu.be/sample_0001)', '# Seen videos'],
    ['mixed: previous line CRLF in an LF file, last line without a final newline', 'x\n# Seen videos\r\n- [x] [A](https://youtu.be/sample_0001)', 'x\n# Seen videos'],
    ['two lines at the end, CRLF, no final newline', 'a\r\n- [x] [A](https://youtu.be/sample_0001)\r\n- [x] [A2](https://youtu.be/sample_0001)', 'a'],
    ['two lines at the end with CRLF', 'a\r\n- [x] [A](https://youtu.be/sample_0001)\r\n- [x] [A2](https://youtu.be/sample_0001)\r\n', 'a\r\n'],
  ])('WR-5/WR-7: undo of a delete gives back the line and its own EOL: %s', (_n, t, after) => {
    const r = ok(editText(t, { kind: 'unmark', video: { id: 'sample_0001', title: 'A' }, ctx: { rule: 'any', section: '' } }));
    expect(r.text).toBe(after);
    expect(applyPatches(r.text, invert(r.patches))).toBe(t);
  });

  const A = '- [x] [A](https://youtu.be/sample_0001)';
  const B = '- [x] [B](https://www.youtube.com/watch?v=sample_0002)';
  it.each([
    ['LF, last line without a final newline', 'a\n' + A, 'a\n' + A + '\n' + B],
    ['CRLF with an earlier CRLF line, last line without a final newline', 'x\r\na\r\n' + A, 'x\r\na\r\n' + A + '\r\n' + B],
    ['a single-line file', A, A + '\n' + B],
    // shortcut: with one CRLF line before the deleted last line, the intermediate text has no EOL left to copy, so the file ends up LF
    ['CRLF with a single earlier line (EOL lost in between)', 'a\r\n' + A, 'a\n' + A + '\n' + B],
  ])('WR-7: undo of a delete after a later append keeps the lines apart: %s', (_n, t, expected) => {
    const any: Ctx = { rule: 'any', section: '' };
    const un = ok(editText(t, { kind: 'unmark', video: { id: 'sample_0001', title: 'A' }, ctx: any }));
    const add = ok(editText(un.text, { kind: 'mark', video: { id: 'sample_0002', title: 'B' }, ctx: any }));
    const undone = ok(editText(add.text, { kind: 'patches', patches: invert(un.patches) }));
    expect(undone.text).toBe(expected);
    expect(parseList(undone.text).map(l => l.id).filter(Boolean)).toEqual(['sample_0001', 'sample_0002']);
  });

  it('WR-4: checked unmarks every checked line with the ID', () => {
    const t = '- [x] [A](https://youtu.be/sample_0001)\n- [X] [A](https://youtu.be/sample_0001)\n';
    const r = ok(editText(t, { kind: 'unmark', video: { id: 'sample_0001', title: 'A' }, ctx }));
    expect(r.text).toBe('- [ ] [A](https://youtu.be/sample_0001)\n- [ ] [A](https://youtu.be/sample_0001)\n');
    expect(applyPatches(r.text, invert(r.patches))).toBe(t);
  });

  it('WR-4: a line with other text gives other-text and leaves the text unchanged', () => {
    const t = '- [x] [A](https://youtu.be/sample_0001) loved it\n- [x] [A](https://youtu.be/sample_0001)\n';
    const c: Ctx = { rule: 'any', section: '' };
    expect(editText(t, { kind: 'unmark', video: { id: 'sample_0001', title: 'A' }, ctx: c })).toEqual({ error: 'other-text' });
    expect(planUnmark(t, { id: 'sample_0001', title: 'A' }, c)).toEqual({ error: 'other-text' });
  });

  it('WR-4: unmarking with no target line is a no-op', () => {
    const t = make(variants[0]);
    expect(editText(t, { kind: 'unmark', video: { id: 'sample_0777', title: 'Zzz' }, ctx })).toEqual({ text: t, patches: [] });
    expect(editText(t, { kind: 'unmark', video: { id: 'sample_0002', title: 'B' }, ctx })).toEqual({ text: t, patches: [] }); // [ ] does not count
  });

  it('WR-4: a title-only match edits the line whose title matched', () => {
    const t = '- [x] [Ação: Um Título!](https://youtu.be/sample_0001)\n- [x] [Other](https://youtu.be/sample_0002)\n';
    const r = ok(editText(t, { kind: 'unmark', video: { id: null, title: 'acao um titulo' }, ctx }));
    expect(r.text).toBe(t.replace('[x] [Ação', '[ ] [Ação'));
    // a different ID that is not in the file also falls back to the title
    const d = ok(editText(t, { kind: 'unmark', video: { id: 'sample_0777', title: 'Other' }, ctx: { rule: 'any', section: '' } }));
    expect(d.text).toBe('- [x] [Ação: Um Título!](https://youtu.be/sample_0001)\n');
    // an empty normalized title never targets anything
    const e = '- [x] [!!!](https://youtu.be/sample_0003)\n';
    expect(editText(e, { kind: 'unmark', video: { id: null, title: '???' }, ctx })).toEqual({ text: e, patches: [] });
    // lines that do not count are not targeted by title
    const nc = '- [ ] [Other](https://youtu.be/sample_0002)\n';
    expect(editText(nc, { kind: 'unmark', video: { id: null, title: 'Other' }, ctx })).toEqual({ text: nc, patches: [] });
  });

  it('WR-7: undo after a later change elsewhere reverses only its own line', () => {
    const t = '- [x] [A](https://youtu.be/sample_0001)\n- [x] [B](https://youtu.be/sample_0002)\n';
    const r = ok(editText(t, markNew));
    // another change shifts the line numbers, and the user edits an unrelated line
    const later = '# New heading\n\n' + r.text.replace('[B]', '[B edited]');
    const undone = ok(editText(later, { kind: 'patches', patches: invert(r.patches) }));
    expect(undone.text).toBe('# New heading\n\n' + t.replace('[B]', '[B edited]'));
    // same for a flip
    const un = ok(editText(t, { kind: 'unmark', video: { id: 'sample_0002', title: 'B' }, ctx }));
    const shifted = 'x\ny\nz\n' + un.text + 'tail\n';
    expect(ok(editText(shifted, { kind: 'patches', patches: invert(un.patches) })).text).toBe('x\ny\nz\n' + t + 'tail\n');
  });

  it('undo whose line is gone gives conflict', () => {
    expect(editText('x', { kind: 'patches', patches: [{ op: 'delete', at: 0, line: 'gone' }] })).toEqual({ error: 'conflict' });
  });

  it.each(['a [b] c\\d', 'Ação 🎬', '日本語のタイトル', 'Line\nbreak'])('AC-6: %s survives write then read', title => {
    const r = ok(editText('', { kind: 'mark', video: { id: 'sample_0001', title }, ctx }));
    expect(parseList(r.text)[0].title).toBe(title.replace(/\r?\n/g, ' '));
  });

  it('planMark and planUnmark are exported plain planners', () => {
    expect(planMark('', { id: 'sample_0099', title: 'Novo' }, ctx)).toEqual([{ op: 'insert', at: 0, line: LINE }]);
    expect(planUnmark('', { id: null, title: 'x' }, ctx)).toEqual([]);
  });
});
