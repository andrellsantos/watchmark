import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { serial } from '../src/background/queue';
import { handleMark, handleUndo, type MarkDeps } from '../src/background/mark';
import { editText } from '../src/core/edit';
import { DEFAULTS } from '../src/core/settings';
import type { Cache, FileState, Settings } from '../src/core/types';
import type { MarkResult, UndoToken } from '../src/shared/messages';

const A = 'aaaaaaaaaaa';
const B = 'bbbbbbbbbbb';
const link = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const undoOf = (r: MarkResult): UndoToken => { if (!r.ok) throw new Error(r.message); return r.undo; };
const vid = (id: string, title = `T ${id}`) => ({ id, title });

interface World {
  settings: Settings; cache: Cache; overrides: Record<string, boolean>;
  file: string; fileFail: FileState | null; editCalls: number;
}
let w: World;
let deps: MarkDeps;

function make(over: { settings?: Partial<Settings>; state?: FileState; file?: string; overrides?: Record<string, boolean> } = {}) {
  const file = over.file ?? '# Seen\n';
  w = {
    settings: { ...DEFAULTS, ...over.settings },
    cache: { text: file, name: 'seen.md', readAt: 1, state: over.state ?? 'ok' },
    overrides: over.overrides ?? {}, file, fileFail: null, editCalls: 0,
  };
  deps = {
    load: async () => ({ settings: w.settings, cache: w.cache, overrides: w.overrides }),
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
  };
}

beforeEach(() => {
  vi.stubGlobal('chrome', { i18n: { getMessage: (key: string) => key } });
  make();
});
afterEach(() => vi.unstubAllGlobals());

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

const NAME = ['seen.md'];
const routingRows: { source: Settings['source']; write: boolean; state: FileState; to: 'file' | 'text' | 'overrides'; on: string; off: string; subs: string[] }[] = [
  { source: 'file', write: true, state: 'ok', to: 'file', on: 'toastAdded', off: 'toastRemoved', subs: NAME },
  { source: 'file', write: false, state: 'ok', to: 'overrides', on: 'toastLocalMarked', off: 'toastLocalUnmarked', subs: [] },
  { source: 'file', write: false, state: 'expired', to: 'overrides', on: 'toastLocalMarked', off: 'toastLocalUnmarked', subs: [] },
  { source: 'url', write: true, state: 'ok', to: 'overrides', on: 'toastLocalMarked', off: 'toastLocalUnmarked', subs: [] },
  { source: 'url', write: false, state: 'none', to: 'overrides', on: 'toastLocalMarked', off: 'toastLocalUnmarked', subs: [] },
  { source: 'text', write: true, state: 'none', to: 'text', on: 'toastAdded', off: 'toastRemoved', subs: ['pastedTextName'] },
  { source: 'text', write: false, state: 'ok', to: 'overrides', on: 'toastLocalMarked', off: 'toastLocalUnmarked', subs: [] },
];

describe('WR-8, WR-9: where a mark is written', () => {
  it.each(routingRows)('mark: %o', async (row) => {
    make({ settings: { source: row.source, writeOnMark: row.write, text: '# Pasted\n' }, state: row.state });
    const r = await handleMark({ video: vid(A), seen: true }, deps);
    expect(r).toMatchObject({ ok: true, message: row.on, subs: row.subs });
    expect(w.file !== '# Seen\n').toBe(row.to === 'file');
    expect(w.settings.text.includes(link(A))).toBe(row.to === 'text');
    expect(w.overrides[A] === true).toBe(row.to === 'overrides');
    if (row.to === 'file') expect(w.cache).toMatchObject({ text: w.file, name: 'seen.md', state: 'ok' });
  });

  it.each(routingRows)('unmark: %o', async (row) => {
    const text = `- [x] [T ${A}](${link(A)})\n`;
    make({ settings: { source: row.source, writeOnMark: row.write, text }, state: row.state, file: text });
    const r = await handleMark({ video: vid(A), seen: false }, deps);
    expect(r).toMatchObject({ ok: true, message: row.off, subs: row.subs });
    expect(w.file.includes('[x]')).toBe(row.to !== 'file');
    expect(w.settings.text.includes('[x]')).toBe(row.to !== 'text');
    expect(w.overrides[A] === false).toBe(row.to === 'overrides');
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
    expect(await handleMark({ video: vid(A), seen: false }, deps)).toEqual({ ok: false, message: 'toastOtherText', subs: [] });
    expect(w.file).toBe(text);
    make({ settings: { rule: 'any', source: 'text', text } });
    expect(await handleMark({ video: vid(A), seen: false }, deps)).toEqual({ ok: false, message: 'toastOtherText', subs: [] });
    expect(w.settings.text).toBe(text);
  });
});

describe('TS-3, D-15: a file that cannot be written', () => {
  it('a mark after a stored locked state, with the file writable again, succeeds and sets the state back to ok', async () => {
    make({ state: 'locked' });
    const r = await handleMark({ video: vid(A), seen: true }, deps);
    expect(r).toMatchObject({ ok: true, message: 'toastAdded' });
    expect(w.editCalls).toBe(1);
    expect(w.file).toContain(link(A));
    expect(w.cache).toMatchObject({ text: w.file, state: 'ok' });
  });

  it.each([['expired', 'errExpired'], ['missing', 'errMissing'], ['locked', 'errLocked'], ['error', 'errGeneric']] as const)(
    'the write itself answers %s → %s, and the state and the old text go to the cache', async (state, key) => {
      make();
      w.fileFail = state;
      expect(await handleMark({ video: vid(A), seen: true }, deps)).toEqual({ ok: false, message: key, subs: ['seen.md'] });
      expect(w.cache).toEqual({ text: '# Seen\n', name: 'seen.md', readAt: 1, state });
      expect(w.file).toBe('# Seen\n');
      expect(w.overrides).toEqual({});
    });

  it('the offscreen message throwing → errGeneric, not an unhandled rejection', async () => {
    make();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    deps.editFile = async () => { throw new Error('no offscreen'); };
    expect(await handleMark({ video: vid(A), seen: true }, deps)).toEqual({ ok: false, message: 'errGeneric', subs: ['seen.md'] });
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

  it('a failed write keeps the override', async () => {
    make({ overrides: { [A]: false } });
    w.fileFail = 'locked';
    await handleMark({ video: vid(A), seen: true }, deps);
    expect(w.overrides).toEqual({ [A]: false });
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
    expect(u).toEqual({ ok: false, message: 'errUndo', subs: [] });
    expect(w.file).toBe('# Seen\n');
  });

  it('undo with an expired file → the access error', async () => {
    make();
    const m = await handleMark({ video: vid(A), seen: true }, deps);
    w.fileFail = 'expired';
    expect(await handleUndo(undoOf(m), deps)).toEqual({ ok: false, message: 'errExpired', subs: ['seen.md'] });
  });
});
