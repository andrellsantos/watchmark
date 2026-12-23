import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { editText } from '../src/core/edit';
import { DEFAULTS } from '../src/core/settings';

type Listener = (...a: any[]) => any;
let store: Record<string, unknown>;
let listeners: Record<string, Listener>;
let file: string;
let sendMessage: ReturnType<typeof vi.fn>;
let session: Record<string, unknown>;
let badge: Record<number, string>;

const A = 'aaaaaaaaaaa';
const send = (msg: unknown, sender: unknown = {}) => new Promise<any>((res) => { listeners.message(msg, sender, res); });
const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  vi.resetModules();
  file = '# Seen\n';
  store = { settings: DEFAULTS, cache: { text: file, name: 'seen.md', readAt: 1, state: 'ok' } };
  listeners = {};
  session = {};
  badge = {};
  const on = (name: string) => ({ addListener: (l: Listener) => { listeners[name] = l; } });
  // The offscreen document, in memory: `read` returns the file, `edit` runs editText on it.
  sendMessage = vi.fn(async (m: { type: string; action: any }) => {
    if (m.type === 'read') return { text: file, name: 'seen.md' };
    const r = editText(file, m.action);
    if ('error' in r) return r;
    file = r.text;
    return { text: r.text, name: 'seen.md', patches: r.patches };
  });
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: async (k: string | string[]) => Object.fromEntries([k].flat().filter((k) => k in store).map((k) => [k, store[k]])),
        set: async (o: Record<string, unknown>) => { Object.assign(store, o); },
      },
      session: { get: async (k: string) => ({ [k]: session[k] }), set: async (o: Record<string, unknown>) => { Object.assign(session, o); } },
      onChanged: on('storage'),
    },
    action: {
      setBadgeText: async ({ tabId, text }: { tabId: number; text: string }) => { badge[tabId] = text; },
      setBadgeBackgroundColor: async () => {},
      setBadgeTextColor: async () => {},
    },
    runtime: { onInstalled: on('installed'), onMessage: on('message'), sendMessage, getContexts: async () => [{}] },
    offscreen: { createDocument: async () => {} },
    alarms: { onAlarm: on('alarm'), create: async () => {}, get: async () => undefined, clear: async () => true },
    tabs: { query: async () => [], onRemoved: on('removed') },
  });
});
afterEach(() => vi.unstubAllGlobals());

// Holds the queue: a mark whose edit waits until `release()`. Whatever is sent next waits behind it.
async function holdQueue(id = A) {
  const real = sendMessage.getMockImplementation() as (m: any) => Promise<any>;
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  sendMessage.mockImplementation(async (m: any) => { if (m.type === 'edit') await gate; return real(m); });
  const marking = send({ type: 'mark', video: { id, title: 'T' }, seen: true });
  await vi.waitFor(() => expect(sendMessage.mock.calls.some(([m]: any[]) => m.type === 'edit')).toBe(true));
  return { release, marking, real };
}

describe('service worker: mark and undo (WR-6, D-08)', () => {
  it('mark writes the file through the offscreen edit message, updates the cache and replies with an undo token', async () => {
    await import('../src/background/index');
    const r = await send({ type: 'mark', video: { id: A, title: 'T' }, seen: true });
    expect(r).toMatchObject({ ok: true, message: 'toastAdded', vars: { file: 'seen.md' }, undo: { where: 'file' } });
    expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({ target: 'offscreen', type: 'edit' }));
    expect((store.cache as { text: string }).text).toBe(file);
    expect(file).toContain(A);
    const u = await send({ type: 'undo', undo: r.undo });
    expect(u.ok).toBe(true);
    expect(file).toBe('# Seen\n');
  });

  it('a mark queued while a reread is pending is not lost', async () => {
    await import('../src/background/index');
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const old = file;
    const real = sendMessage.getMockImplementation() as (m: any) => Promise<any>;
    sendMessage.mockImplementation(async (m: { type: string }) => {
      if (m.type !== 'read') return real(m);
      await gate; // the reread has taken its cache snapshot and waits for the file
      return { text: old, name: 'seen.md' };
    });
    const rereading = send({ type: 'reread' });
    await tick();
    const marking = send({ type: 'mark', video: { id: A, title: 'T' }, seen: true });
    await tick();
    expect(sendMessage.mock.calls.filter(([m]: any[]) => m.type === 'edit')).toHaveLength(0); // waits for the reread
    release();
    await rereading;
    expect(await marking).toMatchObject({ ok: true });
    expect((store.cache as { text: string }).text).toContain(A); // the reread did not put the old text back
  });

  it('tabs that say hello while a reread waits share one read', async () => {
    await import('../src/background/index');
    const q = await holdQueue();
    const all = Promise.all([send({ type: 'hello' }), send({ type: 'hello' }), send({ type: 'reread' })]);
    await tick();
    q.release();
    await all;
    await q.marking;
    expect(sendMessage.mock.calls.filter(([m]: any[]) => m.type === 'read')).toHaveLength(1);
  });

  it('D-29: a request that arrives while a reread RUNS gets its own run, not the old answer', async () => {
    await import('../src/background/index');
    const first = { release: () => {} };
    const real = sendMessage.getMockImplementation() as (m: any) => Promise<any>;
    let held = false;
    const gate = new Promise<void>((r) => { first.release = r; });
    sendMessage.mockImplementation(async (m: any) => {
      if (m.type === 'read' && !held) { held = true; await gate; return { state: 'expired', name: 'seen.md' }; } // the running reread, before Allow access
      return real(m);
    });
    const hello = send({ type: 'hello' });
    await vi.waitFor(() => expect(held).toBe(true));
    const allow = send({ type: 'reread' }); // Allow access, after the grant
    await tick();
    first.release();
    await hello;
    expect(await allow).toMatchObject({ state: 'ok' });
    expect(sendMessage.mock.calls.filter(([m]: any[]) => m.type === 'read')).toHaveLength(2);
  });

  it('FA-9, D-29: a fresh request that joins a waiting reread makes that reread fresh', async () => {
    await import('../src/background/index');
    const q = await holdQueue();
    sendMessage.mockImplementation(async (m: any) => (m.type === 'read' ? { state: 'expired', name: 'b.md' } : q.real(m)));
    const plain = send({ type: 'reread' });
    const fresh = send({ type: 'reread', fresh: true });
    q.release();
    const [a, b] = await Promise.all([plain, fresh]);
    await q.marking;
    expect(a).toEqual({ text: '', name: 'b.md', readAt: 0, state: 'expired' });
    expect(b).toEqual(a);
    expect(store.cache).toEqual(a);
  });

  it('FA-9: a fresh reread after a switch to the file with no file chosen gives state none, so the page shows no button', async () => {
    store.cache = { text: '- [x] [Web](https://youtu.be/bbbbbbbbbbb)', name: 'list.md', readAt: 5, state: 'ok' }; // the web source's list
    sendMessage.mockImplementation(async () => ({ state: 'none' }));
    await import('../src/background/index');
    expect(await send({ type: 'reread', fresh: true })).toEqual({ text: '', name: '', readAt: 0, state: 'none' });
  });

  it('the alarm reread also waits for a mark in front of it', async () => {
    store.settings = DEFAULTS;
    (chrome as any).tabs.query = async () => [{ id: 1 }];
    await import('../src/background/index');
    const order: string[] = [];
    const real = sendMessage.getMockImplementation() as (m: any) => Promise<any>;
    sendMessage.mockImplementation(async (m: { type: string }) => { await tick(); order.push(m.type); return real(m); });
    const marking = send({ type: 'mark', video: { id: A, title: 'T' }, seen: true });
    await listeners.alarm({ name: 'reread' });
    await marking;
    expect(order).toEqual(['edit', 'read']);
    expect((store.cache as { text: string }).text).toContain(A);
  });

  it('a throwing offscreen message gives a reply, not a hung message: the mark waits as pending (D-24)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    sendMessage.mockRejectedValue(new Error('no receiver'));
    await import('../src/background/index');
    expect(await send({ type: 'mark', video: { id: A, title: 'T' }, seen: true })).toMatchObject({ ok: true, message: 'toastPending' });
    expect(store.pending).toEqual([{ id: A, seen: true, title: 'T' }]);
  });

  it('a worker throw answers with a complete sentence, no raw {placeholder}', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await import('../src/background/index');
    (chrome.storage.local as any).get = async () => { throw new Error('storage gone'); };
    const r = await send({ type: 'mark', video: { id: A, title: 'T' }, seen: true });
    expect(r).toMatchObject({ ok: false, message: 'errUnreachable' });
    const { t } = await import('../src/core/i18n');
    expect(t('en-US', r.message, r.vars)).not.toContain('{');
  });

  it('a local mark writes the overrides key', async () => {
    store.settings = { ...DEFAULTS, writeOnMark: false };
    await import('../src/background/index');
    await send({ type: 'mark', video: { id: A, title: 'T' }, seen: true });
    expect(store.overrides).toEqual({ [A]: true });
    expect(sendMessage).not.toHaveBeenCalled();
  });
});

describe('service worker: pending marks and the flush (WR-10, D-24)', () => {
  const edits = () => sendMessage.mock.calls.filter(([m]: any[]) => m.type === 'edit');
  // The offscreen document with access that Chrome took back: reads and edits answer `expired` until `allow()`.
  function expire() {
    const real = sendMessage.getMockImplementation() as (m: any) => Promise<any>;
    let expired = true;
    sendMessage.mockImplementation(async (m: any) => (expired ? { state: 'expired' } : real(m)));
    return { allow: () => { expired = false; }, real };
  }
  const mark = (id: string) => send({ type: 'mark', video: { id, title: `T ${id}` }, seen: true });

  it('marks while expired wait; a reread with access writes them in order, once each, and replies with the final cache', async () => {
    await import('../src/background/index');
    const access = expire();
    const ids = Array.from({ length: 10 }, (_, i) => `id${String(i).padStart(9, '0')}`);
    const results = await Promise.all(ids.map(mark));
    expect(results.every((r) => r.ok && r.message === 'toastPending' && r.undo.where === 'pending')).toBe(true);
    expect((store.pending as unknown[]).length).toBe(10);
    expect(Object.keys(store.overrides as object)).toHaveLength(10);
    expect(file).toBe('# Seen\n');
    expect((store.cache as { state: string }).state).toBe('expired');

    access.allow();
    const cache = await send({ type: 'reread' });
    for (const id of ids) expect(file.split(`v=${id}`).length - 1, id).toBe(1);
    expect(file.split('\n').filter((l) => l.startsWith('- [x]'))).toHaveLength(10);
    expect(store.pending).toEqual([]);
    expect(store.overrides).toEqual({});
    expect(cache).toMatchObject({ text: file, state: 'ok' });
    expect(store.cache).toEqual(cache);
  });

  it('a reread that does not give ok writes nothing and keeps the pending marks', async () => {
    await import('../src/background/index');
    expire();
    await mark(A);
    expect(await send({ type: 'reread' })).toMatchObject({ state: 'expired' });
    expect(edits()).toHaveLength(1); // the mark's own try
    expect(store.pending).toHaveLength(1);
  });

  it('hello and reread at once share one reread and one flush', async () => {
    await import('../src/background/index');
    const access = expire();
    await mark(A);
    access.allow();
    sendMessage.mockClear();
    const q = await holdQueue('ccccccccccc');
    sendMessage.mockClear();
    const all = Promise.all([send({ type: 'hello' }), send({ type: 'reread' }), send({ type: 'reread' })]);
    await tick();
    q.release();
    await all;
    await q.marking;
    expect(sendMessage.mock.calls.filter(([m]: any[]) => m.type === 'read')).toHaveLength(1);
    expect(edits()).toHaveLength(1);
    expect(store.pending).toEqual([]);
  });

  it('a mark queued while the flush waits for the file is not lost', async () => {
    await import('../src/background/index');
    const access = expire();
    await mark(A);
    access.allow();
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const real = sendMessage.getMockImplementation() as (m: any) => Promise<any>;
    sendMessage.mockImplementation(async (m: any) => { if (m.type === 'edit') await gate; return real(m); });
    const rereading = send({ type: 'reread' });
    await vi.waitFor(() => expect(edits()).toHaveLength(2)); // the flush's edit is waiting
    const marking = mark('bbbbbbbbbbb');
    await tick();
    expect(edits()).toHaveLength(2); // the new mark waits behind the flush
    release();
    await rereading;
    expect(await marking).toMatchObject({ ok: true, message: 'toastAdded' });
    expect(file).toBe(`# Seen\n- [x] [T ${A}](https://www.youtube.com/watch?v=${A})\n- [x] [T bbbbbbbbbbb](https://www.youtube.com/watch?v=bbbbbbbbbbb)\n`);
    expect((store.cache as { text: string }).text).toBe(file);
    expect(store.pending).toEqual([]);
  });

  it('a flush that fails keeps the entries, and the reread still answers', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await import('../src/background/index');
    const access = expire();
    await mark(A);
    access.allow();
    const real = access.real;
    sendMessage.mockImplementation(async (m: any) => { if (m.type === 'edit') throw new Error('gone'); return real(m); });
    expect(await send({ type: 'reread' })).toMatchObject({ state: 'error' });
    expect(store.pending).toHaveLength(1);
    expect(store.overrides).toEqual({ [A]: true });
  });
});

describe('service worker: count and the toolbar badge (D-06, PO-9)', () => {
  it('a count from a tab sets that tab\'s badge and stores it in session storage', async () => {
    await import('../src/background/index');
    listeners.message({ type: 'count', seen: 4, total: 9 }, { tab: { id: 7 } }, () => {});
    await vi.waitFor(() => expect(badge[7]).toBe('4'));
    expect(session.counts).toEqual({ 7: { seen: 4, total: 9 } });
    await listeners.removed(7);
    await vi.waitFor(() => expect(session.counts).toEqual({}));
  });

  it('a count from a sender with no tab is ignored', async () => {
    await import('../src/background/index');
    listeners.message({ type: 'count', seen: 4, total: 9 }, {}, () => {});
    await tick();
    expect(session.counts).toBeUndefined();
  });

  it('no badge while marking is off, and it comes back when marking is on', async () => {
    await import('../src/background/index');
    listeners.message({ type: 'count', seen: 4, total: 9 }, { tab: { id: 7 } }, () => {});
    await vi.waitFor(() => expect(badge[7]).toBe('4'));
    store.settings = { ...DEFAULTS, enabled: false };
    listeners.storage({ settings: { oldValue: DEFAULTS, newValue: store.settings } }, 'local');
    await vi.waitFor(() => expect(badge[7]).toBe(''));
    store.settings = DEFAULTS;
    listeners.storage({ settings: { oldValue: { ...DEFAULTS, enabled: false }, newValue: DEFAULTS } }, 'local');
    await vi.waitFor(() => expect(badge[7]).toBe('4'));
  });
});
