import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/core/settings';
import { EMPTY_CACHE } from '../src/shared/storage';

type Listener = (...a: any[]) => any;
let store: Record<string, unknown>;
let listeners: Record<string, Listener>;
let sendMessage: ReturnType<typeof vi.fn>;
let tabs: unknown[];
let alarms: Set<string>;
let ui: string;

beforeEach(() => {
  vi.resetModules();
  store = {};
  listeners = {};
  tabs = [];
  alarms = new Set();
  ui = 'en-US';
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
    i18n: { getUILanguage: () => ui },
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
  it('FA-9: a fresh reread that finds the file expired empties the list and keeps only the name; readAt 0', async () => {
    store.cache = OLD;
    sendMessage.mockResolvedValue({ state: 'expired', name: 'b.md' });
    const { reread } = await import('../src/background/source');
    const c = await reread(true);
    expect(c).toEqual({ text: '', name: 'b.md', readAt: 0, state: 'expired' });
    expect(store.cache).toEqual(c);
  });
  it('FA-9: a fresh reread with no file chosen gives state none, no name, no text', async () => {
    store.cache = OLD;
    sendMessage.mockResolvedValue({ state: 'none' });
    const { reread } = await import('../src/background/source');
    expect(await reread(true)).toEqual({ text: '', name: '', readAt: 0, state: 'none' });
  });
  it('FA-9: a fresh reread whose offscreen message fails also starts from an empty list', async () => {
    store.cache = OLD;
    sendMessage.mockRejectedValue(new Error('no receiver'));
    const { reread } = await import('../src/background/source');
    expect(await reread(true)).toEqual({ text: '', name: '', readAt: 0, state: 'error' });
  });
  it('FA-9: a fresh reread that works is the same as any other', async () => {
    sendMessage.mockResolvedValue({ text: '- [x] new', name: 'b.md' });
    const { reread } = await import('../src/background/source');
    expect(await reread(true)).toMatchObject({ text: '- [x] new', name: 'b.md', state: 'ok' });
  });
  it('FA-4 still holds without `fresh`: an expired answer that carries a name keeps the old list and name', async () => {
    store.cache = OLD;
    sendMessage.mockResolvedValue({ state: 'expired', name: 'seen.md' });
    const { reread } = await import('../src/background/source');
    expect(await reread()).toEqual({ ...OLD, state: 'expired' });
  });
  describe('url (SF-2, SP-1)', () => {
    const URL_ = 'https://example.com/lists/list.md';
    let fetchMock: ReturnType<typeof vi.fn>;
    beforeEach(() => {
      store.settings = { ...DEFAULTS, source: 'url', url: URL_ };
      store.cache = OLD;
      fetchMock = vi.fn(async () => ({ ok: true, status: 200, text: async () => '- [x] [New](https://youtu.be/bbbbbbbbbbb)' }));
      vi.stubGlobal('fetch', fetchMock);
      vi.spyOn(console, 'warn').mockImplementation(() => {});
    });
    afterEach(() => vi.restoreAllMocks());

    it('ok: fetches without cache or credentials, saves text, name "list.md" and state ok; the offscreen document is not used', async () => {
      const { reread } = await import('../src/background/source');
      const c = await reread();
      expect(fetchMock).toHaveBeenCalledWith(URL_, { cache: 'no-store', credentials: 'omit' });
      expect(c).toMatchObject({ text: '- [x] [New](https://youtu.be/bbbbbbbbbbb)', name: 'list.md', state: 'ok' });
      expect(c.error).toBeUndefined();
      expect(c.readAt).toBeGreaterThan(1000);
      expect(store.cache).toEqual(c);
      expect(sendMessage).not.toHaveBeenCalled();
    });
    it('a GitHub page address is read from raw.githubusercontent.com', async () => {
      store.settings = { ...DEFAULTS, source: 'url', url: 'https://github.com/a/b/blob/main/seen.md' };
      const { reread } = await import('../src/background/source');
      await reread();
      expect(fetchMock.mock.calls[0][0]).toBe('https://raw.githubusercontent.com/a/b/main/seen.md');
    });
    it('the name is the last path segment, decoded; the host when the path is /', async () => {
      const { reread } = await import('../src/background/source');
      store.settings = { ...DEFAULTS, source: 'url', url: 'https://example.com/a/seen%20videos.md?x=1' };
      expect((await reread()).name).toBe('seen videos.md');
      store.settings = { ...DEFAULTS, source: 'url', url: 'https://example.com/' };
      expect((await reread()).name).toBe('example.com');
      store.settings = { ...DEFAULTS, source: 'url', url: 'https://example.com/%E0%A4%A.md' }; // malformed escape: no throw
      expect((await reread()).name).toBe('%E0%A4%A.md');
    });
    it('404: state error, error "404", the old text and name stay', async () => {
      fetchMock.mockResolvedValue({ ok: false, status: 404, text: async () => 'Not found' });
      const { reread } = await import('../src/background/source');
      const c = await reread();
      expect(c).toEqual({ ...OLD, state: 'error', error: '404' });
      expect(store.cache).toEqual(c);
      expect(console.warn).toHaveBeenCalled();
    });
    it('FA-9: a fresh reread that fails starts from an empty list with the address\'s name', async () => {
      fetchMock.mockResolvedValue({ ok: false, status: 404, text: async () => '' });
      const { reread } = await import('../src/background/source');
      expect(await reread(true)).toEqual({ text: '', name: 'list.md', readAt: 0, state: 'error', error: '404' });
    });
    it('FA-9: a fresh reread with no address yet clears the other source\'s list; without `fresh` it does not', async () => {
      store.settings = { ...DEFAULTS, source: 'url', url: '' };
      const { reread } = await import('../src/background/source');
      expect(await reread()).toEqual(OLD);
      expect(await reread(true)).toEqual(EMPTY_CACHE);
      expect(store.cache).toEqual(EMPTY_CACHE);
    });
    it('a network error: state error, error is the message, the old text stays', async () => {
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
      const { reread } = await import('../src/background/source');
      expect(await reread()).toEqual({ ...OLD, state: 'error', error: 'Failed to fetch' });
    });
    it('a good read after a failed one clears the error', async () => {
      store.cache = { ...OLD, state: 'error', error: '404' };
      const { reread } = await import('../src/background/source');
      const c = await reread();
      expect(c.state).toBe('ok');
      expect(c).not.toHaveProperty('error');
    });
    it('no address yet: the cache is returned unchanged, with no fetch and no error state', async () => {
      store.settings = { ...DEFAULTS, source: 'url', url: '' };
      const { reread } = await import('../src/background/source');
      expect(await reread()).toEqual(OLD);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(store.cache).toEqual(OLD);
    });
    it('an address that is not https is never fetched', async () => {
      store.settings = { ...DEFAULTS, source: 'url', url: 'http://example.com/list.md' };
      const { reread } = await import('../src/background/source');
      expect(await reread()).toMatchObject({ ...OLD, state: 'error' });
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
  it('text: does nothing', async () => {
    store.settings = { ...DEFAULTS, source: 'text', text: '- [x] a' };
    const { reread } = await import('../src/background/source');
    expect(await reread()).toEqual(EMPTY_CACHE);
    expect(sendMessage).not.toHaveBeenCalled();
    expect(store.cache).toBeUndefined();
  });
});

describe('service worker: install and the update from 0.1.0 (LG-2, D-31)', () => {
  const install = async (reason: 'install' | 'update') => { await import('../src/background/index'); await listeners.installed({ reason }); };
  const { language: _, ...old } = { ...DEFAULTS, mode: 'hide', dimStrength: 40, badgeText: 'Seen' }; // 0.1.0 had no language

  it('install: DEFAULTS in Chrome\'s language', async () => {
    delete store.settings;
    ui = 'pt-BR';
    await install('install');
    expect(store.settings).toEqual({ ...DEFAULTS, language: 'pt-BR' });
  });
  it('update from 0.1.0: the language from Chrome, the stored "Seen" becomes the default, every other field kept', async () => {
    store.settings = old;
    ui = 'pt-PT';
    await install('update');
    expect(store.settings).toEqual({ ...old, language: 'pt-BR', badgeText: null });
  });
  it('update from 0.1.0: a typed badge text is kept', async () => {
    store.settings = { ...old, badgeText: 'Assistido' };
    await install('update');
    expect(store.settings).toEqual({ ...old, language: 'en-US', badgeText: 'Assistido' });
  });
  it('an update with a language already set leaves the settings alone', async () => {
    const now = { ...DEFAULTS, language: 'en-US', badgeText: 'Seen' };
    store.settings = now;
    ui = 'pt-BR';
    await install('update');
    expect(store.settings).toEqual(now);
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
