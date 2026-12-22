import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleMark, type MarkDeps } from '../src/background/mark';
import { flushPending, withEntry } from '../src/background/pending';
import { serial } from '../src/background/queue';
import { editText } from '../src/core/edit';
import { DEFAULTS } from '../src/core/settings';
import type { Cache, FileState, PendingMark, Settings } from '../src/core/types';

const ids = Array.from({ length: 10 }, (_, i) => `id${String(i).padStart(9, '0')}`);
const [A, B, C] = ids;
const link = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const entry = (id: string, seen = true): PendingMark => ({ id, seen, title: `T ${id}` });
const vid = (id: string) => ({ id, title: `T ${id}` });

interface World { settings: Settings; cache: Cache; overrides: Record<string, boolean>; pending: PendingMark[]; file: string; failOn: Set<string>; failState: FileState; saves: Record<string, number> }
let w: World;
let deps: MarkDeps;

function make(over: { settings?: Partial<Settings>; pending?: PendingMark[]; overrides?: Record<string, boolean>; file?: string } = {}) {
  const file = over.file ?? '# Seen\n';
  w = {
    settings: { ...DEFAULTS, ...over.settings }, cache: { text: file, name: 'seen.md', readAt: 1, state: 'expired' },
    overrides: over.overrides ?? {}, pending: over.pending ?? [], file, failOn: new Set(), failState: 'expired', saves: {},
  };
  const count = (k: string) => { w.saves[k] = (w.saves[k] ?? 0) + 1; };
  deps = {
    load: async () => ({ settings: w.settings, cache: w.cache, overrides: w.overrides, pending: w.pending }),
    editFile: async (a) => {
      const id = a.kind === 'mark' || a.kind === 'unmark' ? a.video.id ?? '' : '';
      if (w.failOn.has(id)) return { state: w.failState };
      const text = w.file;
      await new Promise((r) => setTimeout(r, 0));
      const r = editText(text, a);
      if ('error' in r) return r;
      w.file = r.text;
      return { text: r.text, name: 'seen.md', patches: r.patches };
    },
    saveSettings: async (p) => { w.settings = { ...w.settings, ...p }; },
    saveOverrides: async (o) => { count('overrides'); w.overrides = o; },
    saveCache: async (c) => { count('cache'); w.cache = c; },
    savePending: async (p) => { count('pending'); w.pending = p; },
  };
}

beforeEach(() => { vi.stubGlobal('chrome', { i18n: { getMessage: (k: string) => k } }); make(); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('withEntry', () => {
  it('replaces by id, moves the entry to the end, and null removes it', () => {
    const list = [entry(A), entry(B)];
    expect(withEntry(list, A, entry(A, false))).toEqual([entry(B), entry(A, false)]);
    expect(withEntry(list, A, null)).toEqual([entry(B)]);
    expect(withEntry(list, C, null)).toEqual(list);
  });
});

describe('WR-10: flushPending', () => {
  it('writes the entries in order, removes them and their overrides, and writes the cache, overrides and pending once each', async () => {
    make({ pending: [entry(A), entry(B), entry(C, false)], overrides: { [A]: true, [B]: true, [C]: false, other: true }, file: `# Seen\n- [x] [T ${C}](${link(C)})\n` });
    await flushPending(deps);
    expect(w.file).toBe(`# Seen\n- [ ] [T ${C}](${link(C)})\n- [x] [T ${A}](${link(A)})\n- [x] [T ${B}](${link(B)})\n`);
    expect(w.pending).toEqual([]);
    expect(w.overrides).toEqual({ other: true });
    expect(w.cache).toMatchObject({ text: w.file, name: 'seen.md', state: 'ok' });
    expect(w.cache.readAt).toBeGreaterThan(1);
    expect(w.saves).toEqual({ cache: 1, overrides: 1, pending: 1 });
  });

  it('an entry whose line has other text leaves pending and keeps its override', async () => {
    const text = `- [x] [T ${A}](${link(A)}) and a note\n`;
    make({ settings: { rule: 'any' }, pending: [entry(A, false), entry(B)], overrides: { [A]: false, [B]: true }, file: text });
    await flushPending(deps);
    expect(w.pending).toEqual([]);
    expect(w.overrides).toEqual({ [A]: false });
    expect(w.file).toBe(`${text}- [x] [T ${B}](${link(B)})\n`);
  });

  it('a file state stops the flush: the written entries go, the failed one and the rest keep their place, and the cache has that state with the latest text', async () => {
    make({ pending: [entry(A), entry(B), entry(C)], overrides: { [A]: true, [B]: true, [C]: true } });
    w.failOn.add(B);
    w.failState = 'locked';
    await flushPending(deps);
    expect(w.pending).toEqual([entry(B), entry(C)]);
    expect(w.overrides).toEqual({ [B]: true, [C]: true });
    expect(w.file).toContain(link(A));
    expect(w.file).not.toContain(link(B));
    expect(w.cache).toMatchObject({ text: w.file, name: 'seen.md', state: 'locked' });
    expect(w.saves).toEqual({ cache: 1, overrides: 1, pending: 1 });
  });

  it('a state on the first entry keeps everything and keeps the old text', async () => {
    make({ pending: [entry(A), entry(B)] });
    w.failOn.add(A);
    await flushPending(deps);
    expect(w.pending).toEqual([entry(A), entry(B)]);
    expect(w.cache).toEqual({ text: '# Seen\n', name: 'seen.md', readAt: 1, state: 'expired' });
    expect(w.saves).toEqual({ cache: 1 }); // nothing changed in overrides or pending: no storage event for them
  });

  it('a conflict stops the flush and keeps the entry and the rest', async () => {
    make({ pending: [entry(A), entry(B)] });
    const real = deps.editFile;
    deps.editFile = async (a) => (a.kind === 'mark' && a.video.id === B ? { error: 'conflict' } : real(a));
    await flushPending(deps);
    expect(w.pending).toEqual([entry(B)]);
    expect(w.cache.state).toBe('ok');
  });

  it('WR-11: a file that is not UTF-8 stops the flush like a conflict: nothing is written, the entry and the rest stay', async () => {
    make({ pending: [entry(A), entry(B), entry(C)] });
    const real = deps.editFile;
    deps.editFile = async (a) => (a.kind === 'mark' && a.video.id === B ? { error: 'encoding' } : real(a));
    await flushPending(deps);
    expect(w.pending).toEqual([entry(B), entry(C)]);
    expect(w.file).toContain(A);
    expect(w.file).not.toContain(B);
    expect(w.file).not.toContain(C);
  });

  it('a throwing edit stops the flush as an error state', async () => {
    make({ pending: [entry(A)] });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    deps.editFile = async () => { throw new Error('gone'); };
    await flushPending(deps);
    expect(w.pending).toEqual([entry(A)]);
    expect(w.cache.state).toBe('error');
  });

  it('writing off: the entries stay, no edit is made and the cache is untouched; the first flush after writing is on writes them', async () => {
    make({ settings: { writeOnMark: false }, pending: [entry(A)], overrides: { [A]: true } });
    let edits = 0;
    const real = deps.editFile;
    deps.editFile = async (a) => { edits++; return real(a); };
    await flushPending(deps);
    expect(edits).toBe(0);
    expect(w.pending).toEqual([entry(A)]);
    expect(w.overrides).toEqual({ [A]: true });
    expect(w.cache).toEqual({ text: '# Seen\n', name: 'seen.md', readAt: 1, state: 'expired' });
    expect(w.saves).toEqual({});
    w.settings = { ...w.settings, writeOnMark: true };
    await flushPending(deps);
    expect(w.file).toContain(link(A));
    expect(w.pending).toEqual([]);
  });

  it('does nothing for another source or with nothing pending', async () => {
    make({ settings: { source: 'url' }, pending: [entry(A)] });
    await flushPending(deps);
    make();
    await flushPending(deps);
    expect(w.saves).toEqual({});
    expect(w.file).toBe('# Seen\n');
  });
});

describe('AC-12 with pending marks, WR-6', () => {
  it('10 marks while access is expired, then one flush: 10 lines, each id once, nothing left', async () => {
    make();
    w.failOn = new Set(ids);
    const q = serial();
    const results = await Promise.all(ids.map((id) => q(() => handleMark({ video: vid(id), seen: true }, deps))));
    expect(results.every((r) => r.ok && r.message === 'toastPending')).toBe(true);
    expect(w.pending.map((p) => p.id)).toEqual(ids);
    expect(w.file).toBe('# Seen\n');
    w.failOn.clear();
    await q(() => flushPending(deps));
    for (const id of ids) expect(w.file.split(link(id)).length - 1, id).toBe(1);
    expect(w.file.split('\n').filter((l) => l.startsWith('- [x]'))).toEqual(ids.map((id) => `- [x] [T ${id}](${link(id)})`));
    expect(w.pending).toEqual([]);
    expect(w.overrides).toEqual({});
    expect(w.cache).toMatchObject({ text: w.file, state: 'ok' });
  });

  it('a mark queued behind a flush lands after it and is not lost', async () => {
    make({ pending: [entry(A), entry(B)], overrides: { [A]: true, [B]: true } });
    const q = serial();
    const flushing = q(() => flushPending(deps));
    const marking = q(() => handleMark({ video: vid(C), seen: true }, deps));
    await flushing;
    expect(await marking).toMatchObject({ ok: true, message: 'toastAdded' });
    expect(w.file).toBe(`# Seen\n- [x] [T ${A}](${link(A)})\n- [x] [T ${B}](${link(B)})\n- [x] [T ${C}](${link(C)})\n`);
    expect(w.cache.text).toBe(w.file);
    expect(w.pending).toEqual([]);
  });
});
