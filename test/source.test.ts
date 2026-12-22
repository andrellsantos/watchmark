import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/core/settings';
import { EMPTY_CACHE } from '../src/shared/storage';

type Listener = (...a: any[]) => any;
let store: Record<string, unknown>;
let listeners: Record<string, Listener>;
let sendMessage: ReturnType<typeof vi.fn>;
let tabs: unknown[];
let alarms: Set<string>;

beforeEach(() => {
  vi.resetModules();
  store = {};
  listeners = {};
  tabs = [];
  alarms = new Set();
  sendMessage = vi.fn(async () => ({ state: 'none' }));
  const on = (name: string) => ({ addListener: (l: Listener) => { listeners[name] = l; } });
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: async (k: string | string[]) => Object.fromEntries([k].flat().filter((k) => k in store).map((k) => [k, store[k]])),
        set: async (o: Record<string, unknown>) => { Object.assign(store, o); },
      },
      onChanged: on('storage'),
    },
    runtime: {
      onInstalled: on('installed'), onMessage: on('message'), sendMessage,
      getContexts: async () => [{}],
    },
    offscreen: { createDocument: async () => {} },
    alarms: {
      onAlarm: on('alarm'),
      create: async (name: string) => { alarms.add(name); },
      get: async (name: string) => (alarms.has(name) ? { name } : undefined),
      clear: async (name: string) => alarms.delete(name),
    },
    tabs: { query: async () => tabs, onRemoved: on('removed') },
  });
});
afterEach(() => vi.unstubAllGlobals());

const OLD = { text: '- [x] [Old](https://youtu.be/aaaaaaaaaaa)', name: 'seen.md', readAt: 1000, state: 'ok' as const };

describe('reread (FA-4, PO-7)', () => {
  it('file: saves the text, the name, the time and state ok', async () => {
    sendMessage.mockResolvedValue({ text: '- [x] new', name: 'seen.md' });
    const { reread } = await import('../src/background/source');
    const c = await reread();
    expect(sendMessage).toHaveBeenCalledWith({ target: 'offscreen', type: 'read' });
    expect(c).toMatchObject({ text: '- [x] new', name: 'seen.md', state: 'ok' });
    expect(c.readAt).toBeGreaterThan(1000);
    expect(store.cache).toEqual(c);
  });
  it('FA-4: an expired file keeps the cached text and name and sets state expired', async () => {
    store.cache = OLD;
    sendMessage.mockResolvedValue({ state: 'expired' });
    const { reread } = await import('../src/background/source');
    const c = await reread();
    expect(c).toEqual({ ...OLD, state: 'expired' });
    expect(store.cache).toEqual({ ...OLD, state: 'expired' });
  });
  it('FA-7: missing and locked are saved the same way', async () => {
    store.cache = OLD;
    const { reread } = await import('../src/background/source');
    sendMessage.mockResolvedValue({ state: 'missing' });
    expect((await reread()).state).toBe('missing');
    sendMessage.mockResolvedValue({ state: 'locked' });
    expect(await reread()).toEqual({ ...OLD, state: 'locked' });
  });
  it('an offscreen message that fails keeps the text and sets state error', async () => {
    store.cache = OLD;
    sendMessage.mockRejectedValue(new Error('no receiver'));
    const { reread } = await import('../src/background/source');
    expect(await reread()).toEqual({ ...OLD, state: 'error' });
  });
  it('two rereads at once make one offscreen read and share the result', async () => {
    sendMessage.mockResolvedValue({ text: 'once', name: 'seen.md' });
    const { reread } = await import('../src/background/source');
    const [a, b] = await Promise.all([reread(), reread()]);
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
    await reread(); // the in-flight promise is cleared: the next call reads again
    expect(sendMessage).toHaveBeenCalledTimes(2);
  });
  it('url: returns the cache unchanged (Task 16)', async () => {
    store.settings = { ...DEFAULTS, source: 'url' };
    store.cache = OLD;
    const { reread } = await import('../src/background/source');
    expect(await reread()).toEqual(OLD);
    expect(sendMessage).not.toHaveBeenCalled();
  });
  it('text: does nothing', async () => {
    store.settings = { ...DEFAULTS, source: 'text', text: '- [x] a' };
    const { reread } = await import('../src/background/source');
    expect(await reread()).toEqual(EMPTY_CACHE);
    expect(sendMessage).not.toHaveBeenCalled();
    expect(store.cache).toBeUndefined();
  });
});

describe('service worker (SF-5)', () => {
  const send = (msg: unknown) => new Promise((res) => { listeners.message(msg, {}, res); });

  it('onInstalled writes DEFAULTS when settings is missing, and keeps existing ones', async () => {
    await import('../src/background/index');
    await listeners.installed();
    expect(store.settings).toEqual(DEFAULTS);
    store.settings = { ...DEFAULTS, mode: 'hide' };
    await listeners.installed();
    expect((store.settings as { mode: string }).mode).toBe('hide');
  });
  it('hello with autoReload on rereads and creates the alarm', async () => {
    sendMessage.mockResolvedValue({ text: 'x', name: 'seen.md' });
    await import('../src/background/index');
    await send({ type: 'hello' });
    expect((store.cache as { text: string }).text).toBe('x');
    expect(alarms.has('reread')).toBe(true);
  });
  it('hello with autoReload off does neither', async () => {
    store.settings = { ...DEFAULTS, autoReload: false };
    await import('../src/background/index');
    await send({ type: 'hello' });
    expect(sendMessage).not.toHaveBeenCalled();
    expect(alarms.has('reread')).toBe(false);
  });
  it('the reread message rereads, even with autoReload off', async () => {
    store.settings = { ...DEFAULTS, autoReload: false };
    sendMessage.mockResolvedValue({ text: 'y', name: 'seen.md' });
    await import('../src/background/index');
    expect(await send({ type: 'reread' })).toMatchObject({ text: 'y' });
  });
  it('messages addressed to the offscreen document are not answered', async () => {
    await import('../src/background/index');
    expect(listeners.message({ target: 'offscreen', type: 'read' }, {}, () => {})).toBeFalsy();
  });
  it('the alarm rereads while a YouTube tab is open', async () => {
    tabs = [{ id: 1 }];
    alarms.add('reread');
    sendMessage.mockResolvedValue({ text: 'z', name: 'seen.md' });
    await import('../src/background/index');
    await listeners.alarm({ name: 'reread' });
    expect((store.cache as { text: string }).text).toBe('z');
    expect(alarms.has('reread')).toBe(true);
  });
  it('SF-5: the alarm clears itself when no YouTube tab is open', async () => {
    alarms.add('reread');
    await import('../src/background/index');
    await listeners.alarm({ name: 'reread' });
    expect(alarms.has('reread')).toBe(false);
    expect(sendMessage).not.toHaveBeenCalled();
  });
  it('SF-5: the alarm clears itself when autoReload is off', async () => {
    tabs = [{ id: 1 }];
    alarms.add('reread');
    store.settings = { ...DEFAULTS, autoReload: false };
    await import('../src/background/index');
    await listeners.alarm({ name: 'reread' });
    expect(alarms.has('reread')).toBe(false);
    expect(sendMessage).not.toHaveBeenCalled();
  });
});
