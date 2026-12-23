// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/core/settings';
import { EMPTY_CACHE, listText, loadState, onState, saveSettings } from '../src/shared/storage';
import { localize } from '../src/shared/i18n';

let store: Record<string, unknown>;
let changed: ((c: Record<string, unknown>, area: string) => void)[];

beforeEach(() => {
  store = {};
  changed = [];
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: async (keys: string[]) => Object.fromEntries(keys.filter((k) => k in store).map((k) => [k, store[k]])),
        set: async (o: Record<string, unknown>) => { Object.assign(store, o); },
      },
      onChanged: {
        addListener: (l: (typeof changed)[number]) => changed.push(l),
        removeListener: (l: (typeof changed)[number]) => { changed = changed.filter((x) => x !== l); },
      },
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('loadState', () => {
  it('an empty storage gives the defaults, an empty cache, no overrides and no pending marks', async () => {
    expect(await loadState()).toEqual({ settings: DEFAULTS, cache: EMPTY_CACHE, overrides: {}, pending: [] });
  });
  it('applies withDefaults to stored settings', async () => {
    store.settings = { mode: 'hide', bogus: 1 };
    const s = await loadState();
    expect(s.settings).toEqual({ ...DEFAULTS, mode: 'hide' });
  });
  it('returns the stored cache and overrides', async () => {
    const cache = { text: 'a', name: 'n.md', readAt: 5, state: 'ok' };
    store.cache = cache;
    store.overrides = { aaaaaaaaaaa: true };
    const s = await loadState();
    expect(s.cache).toEqual(cache);
    expect(s.overrides).toEqual({ aaaaaaaaaaa: true });
  });
  it('returns the stored pending marks (WR-10), and onState follows that key', async () => {
    store.pending = [{ id: 'aaaaaaaaaaa', seen: true, title: 'A' }];
    expect((await loadState()).pending).toEqual(store.pending);
    const cb = vi.fn();
    onState(cb);
    changed[0]({ pending: {} }, 'local');
    await vi.waitFor(() => expect(cb).toHaveBeenCalledTimes(1));
  });
});

describe('saveSettings and onState', () => {
  it('saveSettings merges the patch into the stored settings', async () => {
    store.settings = { ...DEFAULTS, mode: 'badge' };
    await saveSettings({ dimStrength: 40 });
    expect(store.settings).toEqual({ ...DEFAULTS, mode: 'badge', dimStrength: 40 });
  });
  it('two saves started together both land, and a failed save does not block the next', async () => {
    store.settings = { ...DEFAULTS };
    const set = chrome.storage.local.set;
    await Promise.all([saveSettings({ mode: 'hide' }), saveSettings({ dimStrength: 40 }), saveSettings({ badgeText: 'Done' })]);
    expect(store.settings).toEqual({ ...DEFAULTS, mode: 'hide', dimStrength: 40, badgeText: 'Done' });
    let fail = true;
    chrome.storage.local.set = (async (o: Record<string, unknown>) => { if (fail) { fail = false; throw new Error('disk'); } return set(o); }) as typeof set;
    const first = saveSettings({ mode: 'badge' });
    const second = saveSettings({ rule: 'any' });
    await expect(first).rejects.toThrow('disk');
    await second;
    expect(store.settings).toEqual({ ...DEFAULTS, mode: 'hide', dimStrength: 40, badgeText: 'Done', rule: 'any' });
  });
  it('onState: a failed read (the extension reloaded) is swallowed, not an unhandled rejection (SP-5)', async () => {
    const cb = vi.fn();
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    onState(cb);
    (chrome.storage.local as any).get = async () => { throw new Error('Extension context invalidated.'); };
    changed[0]({ settings: {} }, 'local');
    await new Promise((r) => setTimeout(r, 20));
    process.off('unhandledRejection', unhandled);
    expect(cb).not.toHaveBeenCalled();
    expect(unhandled).not.toHaveBeenCalled();
  });
  it('onState calls back with the new state on a local change, and stops after unsubscribe', async () => {
    const cb = vi.fn();
    const off = onState(cb);
    store.settings = { ...DEFAULTS, mode: 'hide' };
    changed[0]({ settings: {} }, 'local');
    await vi.waitFor(() => expect(cb).toHaveBeenCalledTimes(1));
    expect(cb.mock.calls[0][0].settings.mode).toBe('hide');
    changed[0]({ settings: {} }, 'session'); // another area: ignored
    changed[0]({ counts: {} }, 'local'); // another key: ignored
    await Promise.resolve();
    expect(cb).toHaveBeenCalledTimes(1);
    off();
    expect(changed).toHaveLength(0);
  });
});

describe('listText', () => {
  const cache = { ...EMPTY_CACHE, text: 'from file' };
  it('is the pasted text for source text', () =>
    expect(listText({ ...DEFAULTS, source: 'text', text: 'pasted' }, cache)).toBe('pasted'));
  it('is the cache text for file and url', () => {
    expect(listText({ ...DEFAULTS, source: 'file', text: 'pasted' }, cache)).toBe('from file');
    expect(listText({ ...DEFAULTS, source: 'url' }, cache)).toBe('from file');
  });
});

describe('localize (LG-4)', () => {
  it('fills text, aria-label and placeholder in the language it is given', () => {
    document.body.innerHTML = '<p data-i18n="toastUndo"></p><button data-i18n-label="openSettings"></button><input data-i18n-placeholder="sectionLabel">';
    localize(document, 'en-US');
    expect(document.querySelector('p')!.textContent).toBe('Undo');
    expect(document.querySelector('button')!.getAttribute('aria-label')).toBe('Open settings');
    expect(document.querySelector('input')!.getAttribute('placeholder')).toBe('Section name');
    localize(document, 'pt-BR');
    expect(document.querySelector('p')!.textContent).toBe('Desfazer');
    expect(document.querySelector('button')!.getAttribute('aria-label')).toBe('Abrir configurações');
    expect(document.querySelector('input')!.getAttribute('placeholder')).toBe('Nome da seção');
  });
});
