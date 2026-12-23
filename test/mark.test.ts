import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPending } from '../src/background/pending';
import { serial } from '../src/background/queue';
import { handleMark, handleUndo, type MarkDeps } from '../src/background/mark';
import { editText } from '../src/core/edit';
import { DEFAULTS } from '../src/core/settings';
import type { Cache, FileState, PendingMark, Settings } from '../src/core/types';
import type { MarkResult, UndoToken } from '../src/shared/messages';
import { EMPTY_CACHE } from '../src/shared/storage';

const A = 'aaaaaaaaaaa';
const B = 'bbbbbbbbbbb';
const link = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const undoOf = (r: MarkResult): UndoToken => { if (!r.ok) throw new Error(r.message); return r.undo; };
const vid = (id: string, title = `T ${id}`) => ({ id, title });

interface World {
  settings: Settings; cache: Cache; overrides: Record<string, boolean>; pending: PendingMark[];
  file: string; fileFail: FileState | null; editCalls: number;
}
let w: World;
let deps: MarkDeps;

function make(over: { settings?: Partial<Settings>; state?: FileState; file?: string; overrides?: Record<string, boolean>; pending?: PendingMark[] } = {}) {
  const file = over.file ?? '# Seen\n';
  w = {
    settings: { ...DEFAULTS, ...over.settings },
    cache: { text: file, name: 'seen.md', readAt: 1, state: over.state ?? 'ok' },
    overrides: over.overrides ?? {}, pending: over.pending ?? [], file, fileFail: null, editCalls: 0,
  };
  deps = {
    load: async () => ({ settings: w.settings, cache: w.cache, overrides: w.overrides, pending: w.pending }),
    editFile: async (a) => {
      w.editCalls++;
      if (w.fileFail) return { state: w.fileFail };
      const text = w.file; // read, then write a moment later, like the real file: only the queue keeps two edits from using the same text
      await new Promise((r) => setTimeout(r, 0));
      const r = editText(text, a);
      if ('error' in r) return r;
      w.file = r.text;
      return { text: r.text, name: 'seen.md', patches: r.patches };
    },
    saveSettings: async (p) => { w.settings = { ...w.settings, ...p }; },
    saveOverrides: async (o) => { w.overrides = o; },
    saveCache: async (c) => { w.cache = c; },
    savePending: async (p) => { w.pending = p; },
  };
}

beforeEach(() => make());
afterEach(() => vi.restoreAllMocks());

describe('AC-12, WR-6: marks that start at once', () => {
  it('10 marks started at once → 10 lines, each ID once', async () => {
    const q = serial();
    const ids = Array.from({ length: 10 }, (_, i) => `id${String(i).padStart(9, '0')}`);
    const results = await Promise.all(ids.map((id) => q(() => handleMark({ video: vid(id), seen: true }, deps))));
    expect(results.every((r) => r.ok)).toBe(true);
    for (const id of ids) expect(w.file.split(link(id)).length - 1, id).toBe(1);
    expect(w.file.split('\n').filter((l) => l.startsWith('- [x]'))).toHaveLength(10);
    expect(w.cache.text).toBe(w.file); // every tab sees it through onChanged
  });

  it('the same video marked twice at once → one line', async () => {
    const q = serial();
    await Promise.all([1, 2].map(() => q(() => handleMark({ video: vid(A), seen: true }, deps))));
    expect(w.file.split(link(A))).toHaveLength(2);
  });
});

const NAME = { file: 'seen.md' };
const routingRows: { source: Settings['source']; write: boolean; state: FileState; to: 'file' | 'text' | 'overrides'; on: string; off: string; vars: Record<string, string> }[] = [
  { source: 'file', write: true, state: 'ok', to: 'file', on: 'toastAdded', off: 'toastRemoved', vars: NAME },
  { source: 'file', write: false, state: 'ok', to: 'overrides', on: 'toastLocalMarked', off: 'toastLocalUnmarked', vars: {} },
  { source: 'file', write: false, state: 'expired', to: 'overrides', on: 'toastLocalMarked', off: 'toastLocalUnmarked', vars: {} },
  { source: 'url', write: true, state: 'ok', to: 'overrides', on: 'toastLocalMarked', off: 'toastLocalUnmarked', vars: {} },
  { source: 'url', write: false, state: 'none', to: 'overrides', on: 'toastLocalMarked', off: 'toastLocalUnmarked', vars: {} },
  { source: 'text', write: true, state: 'none', to: 'text', on: 'toastAdded', off: 'toastRemoved', vars: { file: 'your pasted list' } },
  { source: 'text', write: false, state: 'ok', to: 'text', on: 'toastAdded', off: 'toastRemoved', vars: { file: 'your pasted list' } }, // WR-12: pasted text ignores the switch
];

describe('WR-8, WR-12: where a mark is written', () => {
  it.each(routingRows)('mark: %o', async (row) => {
    make({ settings: { source: row.source, writeOnMark: row.write, text: '# Pasted\n' }, state: row.state });
    const r = await handleMark({ video: vid(A), seen: true }, deps);
    expect(r).toMatchObject({ ok: true, message: row.on, vars: row.vars });
    expect(w.file !== '# Seen\n').toBe(row.to === 'file');
    expect(w.settings.text.includes(link(A))).toBe(row.to === 'text');
    expect(w.overrides[A] === true).toBe(row.to === 'overrides');
    if (row.to === 'file') expect(w.cache).toMatchObject({ text: w.file, name: 'seen.md', state: 'ok' });
  });

  it.each(routingRows)('unmark: %o', async (row) => {
    const text = `- [x] [T ${A}](${link(A)})\n`;
    make({ settings: { source: row.source, writeOnMark: row.write, text }, state: row.state, file: text });
    const r = await handleMark({ video: vid(A), seen: false }, deps);
    expect(r).toMatchObject({ ok: true, message: row.off, vars: row.vars });
    expect(w.file.includes('[x]')).toBe(row.to !== 'file');
    expect(w.settings.text.includes('[x]')).toBe(row.to !== 'text');
    expect(w.overrides[A] === false).toBe(row.to === 'overrides');
  });

  it('WR-12: pasted text with writing off still edits the text: no override, the text toast, and Undo removes the line', async () => {
    make({ settings: { source: 'text', writeOnMark: false, text: '# Pasted\n' } });
    const m = await handleMark({ video: vid(A), seen: true }, deps);
    expect(m).toMatchObject({ ok: true, message: 'toastAdded', vars: { file: 'your pasted list' }, undo: { where: 'text' } });
    expect(w.settings.text).toBe(`# Pasted\n- [x] [T ${A}](${link(A)})\n`);
    expect(w.overrides).toEqual({});
    expect(w.editCalls).toBe(0);
    expect(await handleUndo(undoOf(m), deps)).toMatchObject({ ok: true });
    expect(w.settings.text).toBe('# Pasted\n');
    expect(w.overrides).toEqual({});
  });

  it('WR-8: a file source with writing off still takes the override path', async () => {
    make({ settings: { source: 'file', writeOnMark: false } });
    expect(await handleMark({ video: vid(A), seen: true }, deps)).toMatchObject({ ok: true, message: 'toastLocalMarked', undo: { where: 'local' } });
    expect(w.overrides).toEqual({ [A]: true });
    expect(w.file).toBe('# Seen\n');
  });

  it('writeOnMark off with a file source never touches the file', async () => {
    make({ settings: { writeOnMark: false } });
    await handleMark({ video: vid(A), seen: true }, deps);
    expect(w.editCalls).toBe(0);
  });

  it('the section rule adds the line in the section (the settings reach editText)', async () => {
    make({ settings: { rule: 'section', section: 'Seen' }, file: '# Seen\n- [x] [Old](https://youtu.be/ccccccccccc)\n# Later\n' });
    await handleMark({ video: vid(A), seen: true }, deps);
    expect(w.file.split('\n').findIndex((l) => l.includes(A))).toBe(2);
  });

  it('a line with other text → toastOtherText, nothing written', async () => {
    const text = `- [x] [T](${link(A)}) and a note\n`;
    make({ settings: { rule: 'any' }, file: text });
    expect(await handleMark({ video: vid(A), seen: false }, deps)).toEqual({ ok: false, message: 'toastOtherText', vars: {} });
    expect(w.file).toBe(text);
    make({ settings: { rule: 'any', source: 'text', text } });
    expect(await handleMark({ video: vid(A), seen: false }, deps)).toEqual({ ok: false, message: 'toastOtherText', vars: {} });
    expect(w.settings.text).toBe(text);
  });
});

describe('TS-3, D-15, D-24: a file that cannot be written', () => {
  it('a mark after a stored locked state, with the file writable again, succeeds and sets the state back to ok', async () => {
    make({ state: 'locked' });
    const r = await handleMark({ video: vid(A), seen: true }, deps);
    expect(r).toMatchObject({ ok: true, message: 'toastAdded' });
    expect(w.editCalls).toBe(1);
    expect(w.file).toContain(link(A));
    expect(w.cache).toMatchObject({ text: w.file, state: 'ok' });
  });

  it.each(['expired', 'missing', 'locked', 'error'] as const)(
    'the write itself answers %s → a pending mark: ok, toastPending, the state and the old text go to the cache (D-24)', async (state) => {
      make();
      w.fileFail = state;
      const r = await handleMark({ video: vid(A), seen: true }, deps);
      expect(r).toMatchObject({ ok: true, message: 'toastPending', vars: { file: 'seen.md' }, undo: { where: 'pending', id: A, before: null, pendingBefore: null } });
      expect(w.cache).toEqual({ text: '# Seen\n', name: 'seen.md', readAt: 1, state });
      expect(w.file).toBe('# Seen\n');
      expect(w.overrides).toEqual({ [A]: true });
      expect(w.pending).toEqual([{ id: A, seen: true, title: `T ${A}` }]);
    });

  it('the offscreen message throwing → a pending mark too, not an unhandled rejection', async () => {
    make();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    deps.editFile = async () => { throw new Error('no offscreen'); };
    expect(await handleMark({ video: vid(A), seen: true }, deps)).toMatchObject({ ok: true, message: 'toastPending' });
    expect(w.pending).toHaveLength(1);
    expect(w.cache.state).toBe('error');
  });

  it('no file name yet → toastPendingNoName with no placeholder', async () => {
    make();
    w.cache = { ...EMPTY_CACHE };
    w.fileFail = 'expired';
    expect(await handleMark({ video: vid(A), seen: true }, deps)).toMatchObject({ ok: true, message: 'toastPendingNoName', vars: {} });
  });

  it('an unmark is kept the same way', async () => {
    make();
    w.fileFail = 'expired';
    await handleMark({ video: vid(A), seen: false }, deps);
    expect(w.overrides).toEqual({ [A]: false });
    expect(w.pending).toEqual([{ id: A, seen: false, title: `T ${A}` }]);
  });

  it('two clicks on one id leave one entry with the last value, at the end', async () => {
    make();
    w.fileFail = 'expired';
    await handleMark({ video: vid(A), seen: true }, deps);
    await handleMark({ video: vid(B), seen: true }, deps);
    await handleMark({ video: vid(A, 'New'), seen: false }, deps);
    expect(w.pending).toEqual([{ id: B, seen: true, title: `T ${B}` }, { id: A, seen: false, title: 'New' }]);
    expect(w.overrides).toEqual({ [A]: false, [B]: true });
  });

  it('undo restores the override and the pending entry; the redo token puts the mark back', async () => {
    make({ overrides: { [A]: false }, pending: [{ id: A, seen: false, title: 'Old' }, { id: B, seen: true, title: 'B' }] });
    w.fileFail = 'expired';
    const m = await handleMark({ video: vid(A), seen: true }, deps);
    expect(m).toMatchObject({ undo: { where: 'pending', id: A, before: false, pendingBefore: { id: A, seen: false, title: 'Old' } } });
    expect(w.pending.map((p) => p.id)).toEqual([B, A]);
    const u = await handleUndo(undoOf(m), deps);
    expect(u).toMatchObject({ ok: true, message: '' });
    expect(w.overrides).toEqual({ [A]: false });
    expect(w.pending).toEqual(expect.arrayContaining([{ id: A, seen: false, title: 'Old' }, { id: B, seen: true, title: 'B' }]));
    expect(w.pending).toHaveLength(2);
    await handleUndo(undoOf(u), deps); // redo
    expect(w.overrides).toEqual({ [A]: true });
    expect(w.pending.find((p) => p.id === A)).toEqual({ id: A, seen: true, title: `T ${A}` });
  });

  it('undo of a first pending mark removes both', async () => {
    make();
    w.fileFail = 'expired';
    const m = await handleMark({ video: vid(A), seen: true }, deps);
    await handleUndo(undoOf(m), deps);
    expect(w.overrides).toEqual({});
    expect(w.pending).toEqual([]);
    expect(w.editCalls).toBe(1); // undo never touches the file
  });

  it('ruling 2: a direct mark that reaches the file drops the pending entry of that id, and keeps the others', async () => {
    make({ pending: [{ id: A, seen: false, title: 'old' }, { id: B, seen: true, title: 'B' }], overrides: { [A]: false, [B]: true } });
    await handleMark({ video: vid(A), seen: true }, deps);
    expect(w.file).toContain(link(A));
    expect(w.pending).toEqual([{ id: B, seen: true, title: 'B' }]);
    expect(w.overrides).toEqual({ [B]: true });
  });

  it('ruling 2, extended: a local mark (writing off) or a text mark drops that id\'s pending entry; a flush then writes nothing old and the newer override stays', async () => {
    make({ pending: [{ id: A, seen: true, title: 'A' }, { id: B, seen: true, title: 'B' }], overrides: { [A]: true, [B]: true } });
    w.settings = { ...w.settings, writeOnMark: false };
    await handleMark({ video: vid(A), seen: false }, deps);
    expect(w.pending).toEqual([{ id: B, seen: true, title: 'B' }]);
    expect(w.overrides).toEqual({ [A]: false, [B]: true });
    w.settings = { ...w.settings, writeOnMark: true };
    await flushPending(deps);
    expect(w.file).not.toContain(link(A)); // the old "seen" value was not written
    expect(w.file).toContain(link(B));
    expect(w.overrides).toEqual({ [A]: false }); // the newer local choice stays
    make({ settings: { source: 'text', text: '# P\n' }, pending: [{ id: A, seen: true, title: 'A' }] });
    await handleMark({ video: vid(A), seen: true }, deps);
    expect(w.pending).toEqual([]);
  });

  it('Undo of a local mark that dropped a pending entry puts the entry back; the redo drops it again', async () => {
    const e = { id: A, seen: true, title: 'A' };
    make({ settings: { writeOnMark: false }, pending: [e, { id: B, seen: true, title: 'B' }], overrides: { [A]: true } });
    const m = await handleMark({ video: vid(A), seen: false }, deps);
    expect(m).toMatchObject({ undo: { where: 'local', id: A, before: true, pending: { id: A, before: e } } });
    expect(w.pending.map((p) => p.id)).toEqual([B]);
    const u = await handleUndo(undoOf(m), deps);
    expect(w.overrides).toEqual({ [A]: true });
    expect(w.pending).toEqual(expect.arrayContaining([e]));
    expect(w.pending).toHaveLength(2);
    await handleUndo(undoOf(u), deps); // redo
    expect(w.overrides).toEqual({ [A]: false });
    expect(w.pending.map((p) => p.id)).toEqual([B]);
  });

  it('Undo of a file mark that dropped a pending entry puts the entry back; the redo drops it again', async () => {
    const e = { id: A, seen: false, title: 'old' };
    make({ pending: [e], overrides: { [A]: false } });
    const m = await handleMark({ video: vid(A), seen: true }, deps);
    expect(m).toMatchObject({ ok: true, undo: { where: 'file', pending: { id: A, before: e }, override: { id: A, before: false } } });
    expect(w.pending).toEqual([]);
    const u = await handleUndo(undoOf(m), deps);
    expect(w.pending).toEqual([e]);
    expect(w.overrides).toEqual({ [A]: false });
    expect(w.file).not.toContain(link(A));
    await handleUndo(undoOf(u), deps); // redo
    expect(w.pending).toEqual([]);
    expect(w.file).toContain(link(A));
  });

  it('a mark that drops nothing puts no pending field on the token', async () => {
    make({ settings: { writeOnMark: false } });
    expect(undoOf(await handleMark({ video: vid(A), seen: true }, deps))).not.toHaveProperty('pending');
  });

  it('writing off, a web source and pasted text never make pending marks', async () => {
    for (const settings of [{ writeOnMark: false }, { source: 'url' as const }, { source: 'text' as const, text: '# P\n' }]) {
      make({ settings });
      w.fileFail = 'expired';
      await handleMark({ video: vid(A), seen: true }, deps);
      expect(w.pending).toEqual([]);
    }
  });
});

describe('ruling 2: the cache follows every successful file edit', () => {
  it('a mark that changes nothing still writes the fresh text and state ok', async () => {
    const text = `- [x] [T ${A}](${link(A)})\n`;
    make({ file: text });
    w.cache = { text: 'stale', name: 'seen.md', readAt: 1, state: 'error' };
    const r = await handleMark({ video: vid(A), seen: true }, deps);
    expect(r).toMatchObject({ ok: true, message: 'toastAdded' });
    expect(w.cache).toMatchObject({ text, name: 'seen.md', state: 'ok' });
    expect(w.cache.readAt).toBeGreaterThan(1);
  });
});

describe('D-17: a stale override and a file or text write', () => {
  it.each(['file', 'text'] as const)('%s: the mark writes and removes the override; undo reverts the write and restores it', async (source) => {
    make({ settings: { source, text: '# Pasted\n' }, overrides: { [A]: false, [B]: true } });
    const m = await handleMark({ video: vid(A), seen: true }, deps);
    expect(m).toMatchObject({ ok: true, undo: { where: source, override: { id: A, before: false } } });
    expect(w.overrides).toEqual({ [B]: true });
    expect((source === 'file' ? w.file : w.settings.text).includes(link(A))).toBe(true);
    const u = await handleUndo(undoOf(m), deps);
    expect(u).toMatchObject({ ok: true, undo: { override: { id: A, before: null } } }); // the redo removes it again
    expect(w.overrides).toEqual({ [A]: false, [B]: true });
    expect((source === 'file' ? w.file : w.settings.text).includes(link(A))).toBe(false);
    await handleUndo(undoOf(u), deps); // redo
    expect(w.overrides).toEqual({ [B]: true });
    expect((source === 'file' ? w.file : w.settings.text).includes(link(A))).toBe(true);
  });

  it('a mark with no override leaves overrides untouched and puts none on the token', async () => {
    make({ overrides: { [B]: true } });
    const saved = vi.fn();
    deps.saveOverrides = async (o) => { saved(o); };
    const m = await handleMark({ video: vid(A), seen: true }, deps);
    expect(saved).not.toHaveBeenCalled();
    expect(undoOf(m)).not.toHaveProperty('override');
    expect(w.overrides).toEqual({ [B]: true });
  });

  it('a failed write does not remove the override: the pending mark sets it to the new value (D-24)', async () => {
    make({ overrides: { [A]: false } });
    w.fileFail = 'locked';
    await handleMark({ video: vid(A), seen: true }, deps);
    expect(w.overrides).toEqual({ [A]: true });
  });
});

describe('WR-7: undo', () => {
  it('undo of a file mark applies the inverted patches and gives back the file as it was', async () => {
    const before = '\uFEFF# Seen\r\n- [x] [Old](https://youtu.be/ccccccccccc)'; // BOM, CRLF, no final newline
    make({ file: before });
    const m = await handleMark({ video: vid(A), seen: true }, deps);
    expect(m.ok && m.undo.where === 'file').toBe(true);
    expect(w.file).not.toBe(before);
    const u = await handleUndo(undoOf(m), deps);
    expect(u.ok).toBe(true);
    expect(w.file).toBe(before);
    expect(w.cache.text).toBe(before);
  });

  it('undo reverses only its own change: a line another tab added stays', async () => {
    make();
    const m = await handleMark({ video: vid(A), seen: true }, deps);
    await handleMark({ video: vid(B), seen: true }, deps);
    const u = await handleUndo(undoOf(m), deps);
    expect(u.ok).toBe(true);
    expect(w.file).toBe(`# Seen\n- [x] [T ${B}](${link(B)})\n`);
  });

  it('undo of a text mark restores the pasted text', async () => {
    make({ settings: { source: 'text', text: '# Pasted\n' } });
    const m = await handleMark({ video: vid(A), seen: true }, deps);
    expect(m.ok && m.undo.where === 'text').toBe(true);
    await handleUndo(undoOf(m), deps);
    expect(w.settings.text).toBe('# Pasted\n');
  });

  it('undo of a local mark restores the previous override, or removes the key when there was none', async () => {
    make({ settings: { writeOnMark: false }, overrides: { [A]: false } });
    const m1 = await handleMark({ video: vid(A), seen: true }, deps);
    expect(m1).toMatchObject({ ok: true, undo: { where: 'local', id: A, before: false } });
    await handleUndo(undoOf(m1), deps);
    expect(w.overrides).toEqual({ [A]: false });

    const m2 = await handleMark({ video: vid(B), seen: true }, deps);
    expect(m2).toMatchObject({ ok: true, undo: { where: 'local', id: B, before: null } });
    await handleUndo(undoOf(m2), deps);
    expect(w.overrides).toEqual({ [A]: false });
    expect(B in w.overrides).toBe(false);
  });

  it('undo conflict → errUndo, file untouched', async () => {
    make();
    const m = await handleMark({ video: vid(A), seen: true }, deps);
    w.file = '# Seen\n'; // the user removed the line by hand
    const u = await handleUndo(undoOf(m), deps);
    expect(u).toEqual({ ok: false, message: 'errUndo', vars: {} });
    expect(w.file).toBe('# Seen\n');
  });

  it('WR-11: a mark on a file that is not UTF-8 gives errEncoding and keeps no override and no pending entry', async () => {
    make({ overrides: { [B]: true } });
    deps.editFile = async () => ({ error: 'encoding' });
    expect(await handleMark({ video: vid(A), seen: true }, deps)).toEqual({ ok: false, message: 'errEncoding', vars: { file: 'seen.md' } });
    expect(w.overrides).toEqual({ [B]: true });
    expect(w.pending).toEqual([]);
    expect(w.cache).toEqual({ text: '# Seen\n', name: 'seen.md', readAt: 1, state: 'ok' });
  });

  it('WR-11: undo of a file mark that meets a file that is not UTF-8 gives errEncoding', async () => {
    make();
    const m = await handleMark({ video: vid(A), seen: true }, deps);
    deps.editFile = async () => ({ error: 'encoding' });
    expect(await handleUndo(undoOf(m), deps)).toEqual({ ok: false, message: 'errEncoding', vars: { file: 'seen.md' } });
  });

  it('undo with an expired file → the access error', async () => {
    make();
    const m = await handleMark({ video: vid(A), seen: true }, deps);
    w.fileFail = 'expired';
    expect(await handleUndo(undoOf(m), deps)).toEqual({ ok: false, message: 'errExpired', vars: { file: 'seen.md' } });
  });
});
