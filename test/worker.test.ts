import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { editText } from '../src/core/edit';
import { DEFAULTS } from '../src/core/settings';

type Listener = (...a: any[]) => any;
let store: Record<string, unknown>;
let listeners: Record<string, Listener>;
let file: string;
let sendMessage: ReturnType<typeof vi.fn>;

const A = 'aaaaaaaaaaa';
const send = (msg: unknown) => new Promise<any>((res) => { listeners.message(msg, {}, res); });
const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  vi.resetModules();
  file = '# Seen\n';
  store = { settings: DEFAULTS, cache: { text: file, name: 'seen.md', readAt: 1, state: 'ok' } };
  listeners = {};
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
    },
    runtime: { onInstalled: on('installed'), onMessage: on('message'), sendMessage, getContexts: async () => [{}] },
    offscreen: { createDocument: async () => {} },
    alarms: { onAlarm: on('alarm'), create: async () => {}, get: async () => undefined, clear: async () => true },
    tabs: { query: async () => [] },
    i18n: { getMessage: (key: string) => key },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('service worker: mark and undo (WR-6, D-08)', () => {
  it('mark writes the file through the offscreen edit message, updates the cache and replies with an undo token', async () => {
    await import('../src/background/index');
    const r = await send({ type: 'mark', video: { id: A, title: 'T' }, seen: true });
    expect(r).toMatchObject({ ok: true, message: 'toastAdded', subs: ['seen.md'], undo: { where: 'file' } });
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
    await Promise.all([send({ type: 'hello' }), send({ type: 'hello' }), send({ type: 'reread' })]);
    expect(sendMessage.mock.calls.filter(([m]: any[]) => m.type === 'read')).toHaveLength(1);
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

  it('a throwing offscreen message gives an errGeneric reply, not a hung message', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    sendMessage.mockRejectedValue(new Error('no receiver'));
    await import('../src/background/index');
    expect(await send({ type: 'mark', video: { id: A, title: 'T' }, seen: true })).toMatchObject({ ok: false, message: 'errGeneric' });
  });

  it('a local mark writes the overrides key', async () => {
    store.settings = { ...DEFAULTS, writeOnMark: false };
    await import('../src/background/index');
    await send({ type: 'mark', video: { id: A, title: 'T' }, seen: true });
    expect(store.overrides).toEqual({ [A]: true });
    expect(sendMessage).not.toHaveBeenCalled();
  });
});
