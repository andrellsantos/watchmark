// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/core/settings';
import type { Cache, PendingMark, Settings } from '../src/core/types';

type Handle = { requestPermission: ReturnType<typeof vi.fn> };
let handle: Handle | null;
vi.mock('../src/shared/handle', () => ({ loadHandle: async () => handle }));

const LIST = '- [x] [A](https://www.youtube.com/watch?v=aaaaaaaaaaa)\n- [x] [B](https://www.youtube.com/watch?v=bbbbbbbbbbb)\n- [ ] [C](https://www.youtube.com/watch?v=ccccccccccc)\n';
const NOW = new Date(2026, 11, 22, 12, 0).getTime();
const cache = (p: Partial<Cache> = {}): Cache => ({ text: LIST, name: 'seen.md', readAt: NOW - 120e3, state: 'ok', ...p });

let local: Record<string, unknown>;
let session: Record<string, unknown>;
let changed: ((c: Record<string, { newValue?: unknown }>, area: string) => void)[];
let sendMessage: ReturnType<typeof vi.fn>;
let create: ReturnType<typeof vi.fn>;
let openOptionsPage: ReturnType<typeof vi.fn>;

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const idle = () => new Promise((r) => setTimeout(r, 0));
const setLocal = async (o: Record<string, unknown>) => {
  Object.assign(local, o);
  changed.forEach((l) => l(Object.fromEntries(Object.keys(o).map((k) => [k, { newValue: o[k] }])), 'local'));
  await idle();
};

async function boot(p: { settings?: Partial<Settings>; cache?: Cache; pending?: PendingMark[]; counts?: Record<number, { seen: number; total: number }>; grant?: 'granted' | 'prompt' | 'denied' | 'throw' | 'nohandle'; url?: string } = {}) {
  vi.resetModules();
  local = { settings: { ...DEFAULTS, ...p.settings }, cache: p.cache ?? cache(), ...(p.pending && { pending: p.pending }) };
  session = { counts: p.counts ?? { 7: { seen: 4, total: 9 } } };
  changed = [];
  handle = p.grant === 'nohandle' || (p.settings?.source && p.settings.source !== 'file') ? null
    : { requestPermission: vi.fn(async () => { if (p.grant === 'throw') throw new Error('no activation'); return p.grant ?? 'granted'; }) };
  sendMessage = vi.fn(async () => cache());
  create = vi.fn(async () => ({}));
  openOptionsPage = vi.fn(async () => {});
  vi.stubGlobal('chrome', {
    // No runtime.onMessage on purpose: the popup must not register one (offscreen messages reach every extension page).
    runtime: { sendMessage, getURL: (path: string) => `chrome-extension://id/${path}`, openOptionsPage },
    tabs: { query: async () => [{ id: 7, url: p.url ?? 'https://www.youtube.com/watch?v=x' }], create },
    storage: {
      local: {
        get: async (k: string | string[]) => Object.fromEntries([k].flat().filter((x) => x in local).map((x) => [x, local[x]])),
        set: async (o: Record<string, unknown>) => { await setLocal(o); },
      },
      session: { get: async (k: string) => ({ [k]: session[k] }) },
      onChanged: { addListener: (l: never) => { changed.push(l); }, removeListener: () => {} },
    },
  });
  vi.setSystemTime(NOW);
  const doc = new DOMParser().parseFromString(readFileSync('src/popup/popup.html', 'utf8').replace(/<link[^>]*>/g, ''), 'text/html');
  document.body.innerHTML = doc.body.innerHTML.replace(/<script[\s\S]*?<\/script>/g, '');
  await import('../src/popup/popup');
  await vi.waitFor(() => expect(document.body.dataset.view).toBeTruthy());
}
const visible = () => [...document.querySelectorAll<HTMLElement>('[data-views]')].filter((e) => !e.hidden).map((e) => e.id).filter(Boolean);
const click = (id: string) => $(id).dispatchEvent(new MouseEvent('click', { bubbles: true }));

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); document.body.innerHTML = ''; });

describe('popup, connected (PO-1 to PO-4)', () => {
  it('shows the count, the mode, the file row and no other state', async () => {
    await boot();
    expect(document.body.dataset.view).toBe('connected');
    expect($('big').textContent).toBe('4');
    expect($('rest').textContent).toBe('of 9 videos on this page already seen');
    expect($('switch').getAttribute('aria-checked')).toBe('true');
    expect(document.querySelector<HTMLInputElement>('input[value="dim"]')!.checked).toBe(true);
    expect($('fileName').textContent).toBe('seen.md');
    expect($('fileMeta').textContent).toBe('2 videos, read 2 min ago');
    expect(visible()).toEqual(expect.arrayContaining(['switch', 'count', 'status']));
    expect(visible()).not.toContain('firstUse');
    expect(visible()).not.toContain('expired');
  });

  it('PO-1: the count follows the session counts while the popup is open', async () => {
    await boot();
    session.counts = { 7: { seen: 5, total: 10 } };
    changed.forEach((l) => l({ counts: { newValue: session.counts } }, 'session'));
    expect($('big').textContent).toBe('5');
    expect($('rest').textContent).toBe('of 10 videos on this page already seen');
  });

  it('PO-2: the switch saves enabled and the popup turns to the off view with no number (PO-5)', async () => {
    await boot();
    click('switch');
    await vi.waitFor(() => expect((local.settings as Settings).enabled).toBe(false));
    await vi.waitFor(() => expect(document.body.dataset.view).toBe('off'));
    expect($('switch').getAttribute('aria-checked')).toBe('false');
    expect($('big').hidden).toBe(true);
    expect($('rest').textContent).toBe('Marking is off');
  });

  it('PO-3: a mode radio saves mode', async () => {
    await boot();
    const hide = document.querySelector<HTMLInputElement>('input[value="hide"]')!;
    hide.checked = true;
    hide.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => expect((local.settings as Settings).mode).toBe('hide'));
  });

  it('PO-4: the reread button sends reread', async () => {
    await boot();
    click('reread');
    await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith({ type: 'reread' }));
  });

  it('a missing file is named in the file row, the view stays connected', async () => {
    await boot({ cache: cache({ state: 'missing' }) });
    expect(document.body.dataset.view).toBe('connected');
    expect($('fileMeta').textContent).toBe('seen.md was moved or deleted.');
  });

  it('pasted text shows its name and no read time', async () => {
    await boot({ settings: { source: 'text', text: LIST }, cache: cache({ name: '', readAt: 0 }) });
    expect($('fileName').textContent).toBe('your pasted list');
    expect($('fileMeta').textContent).toBe('2 videos');
  });

  it('Open settings opens the options page', async () => {
    await boot();
    click('openSettings');
    expect(openOptionsPage).toHaveBeenCalledOnce();
  });
});

describe('popup in Portuguese (LG-4, LG-7)', () => {
  it('the page and the computed text follow the language of the settings', async () => {
    await boot({ settings: { language: 'pt-BR' } });
    expect($('showLabel').textContent).toBe('Como mostrar os vídeos vistos');
    expect($('rest').textContent).toBe('de 9 vídeos desta página já vistos');
    expect($('fileMeta').textContent).toBe('2 vídeos, lido há 2 min');
    expect($('switch').getAttribute('aria-label')).toBe('Marcação ligada ou desligada');
  });
});

describe('popup, a language change while open (LG-3)', () => {
  it('sets <html lang> and re-translates the page and the computed text without a reload', async () => {
    await boot();
    expect(document.documentElement.lang).toBe('en-US');
    expect($('showLabel').textContent).toBe('How to show seen videos');
    await setLocal({ settings: { ...DEFAULTS, language: 'pt-BR' } });
    expect(document.documentElement.lang).toBe('pt-BR');
    expect($('showLabel').textContent).toBe('Como mostrar os vídeos vistos');
    expect($('fileMeta').textContent).toBe('2 vídeos, lido há 2 min');
  });
});

describe('popup, other states (PO-5 to PO-8)', () => {
  it('PO-8: a tab that is not YouTube shows "Open YouTube to see your marks"', async () => {
    await boot({ url: 'https://example.com/' });
    expect(document.body.dataset.view).toBe('not-youtube');
    expect($('big').hidden).toBe(true);
    expect($('rest').textContent).toBe('Open YouTube to see your marks');
  });

  it('PO-6: first use, and its buttons open the MD file tab, the second ready to create', async () => {
    await boot({ grant: 'nohandle' });
    expect(document.body.dataset.view).toBe('first-use');
    expect(visible()).toContain('firstUse');
    expect(visible()).not.toContain('switch');
    click('chooseFile');
    click('createFile');
    expect(create.mock.calls.map(([a]) => a.url)).toEqual([
      'chrome-extension://id/src/options/options.html#file',
      'chrome-extension://id/src/options/options.html?create=1#file',
    ]);
  });

  it('PO-7: access expired shows the last read; Use another file opens the MD file tab', async () => {
    await boot({ cache: cache({ state: 'expired', readAt: new Date(2026, 11, 21, 21, 14).getTime() }) });
    expect(document.body.dataset.view).toBe('expired');
    expect($('expiredBody').textContent!.replace(/\u202f/g, ' ')).toBe('Until then, the page uses the last read of seen.md, from yesterday at 9:14 PM, with 2 videos.');
    expect($('expiredBody').querySelector('code')!.textContent).toBe('seen.md');
    click('another');
    expect(create.mock.calls[0][0].url).toBe('chrome-extension://id/src/options/options.html#file');
  });
});

describe('FA-9: access expired with nothing read from the file', () => {
  it('says there is no list, not "from 1970-01-01"', async () => {
    await boot({ cache: cache({ state: 'expired', readAt: 0, text: '' }) });
    expect(document.body.dataset.view).toBe('expired');
    expect($('expiredBody').textContent).toBe('Until then, the page has no list from seen.md.');
    expect($('expiredBody').querySelector('code')!.textContent).toBe('seen.md');
  });
});

describe('PO-10: the pending line', () => {
  const one = [{ id: 'aaaaaaaaaaa', seen: true, title: 'A' }];
  const two = [...one, { id: 'bbbbbbbbbbb', seen: false, title: 'B' }];

  it('shows in the file row, singular and plural, and goes when the list empties', async () => {
    await boot({ pending: one });
    expect($('filePending').hidden).toBe(false);
    expect($('filePending').textContent).toBe('1 mark waiting to be written to seen.md');
    await setLocal({ pending: two });
    expect($('filePending').textContent).toBe('2 marks waiting to be written to seen.md');
    await setLocal({ pending: [] });
    expect($('filePending').hidden).toBe(true);
    expect($('filePending').textContent).toBe('');
  });

  it('shows in the expired view too, above Allow access', async () => {
    await boot({ pending: two, cache: cache({ state: 'expired' }) });
    expect(document.body.dataset.view).toBe('expired');
    expect($('expiredPending').hidden).toBe(false);
    expect($('expiredPending').textContent).toBe('2 marks waiting to be written to seen.md');
    expect($('expiredPending').parentElement!.hidden).toBe(false);
  });

  it('says "your list" when the file has no name yet, and hides while writing is off', async () => {
    await boot({ pending: one, cache: cache({ name: '', readAt: 0, state: 'none' }) });
    expect($('filePending').textContent).toBe('1 mark waiting to be written to your list');
    await boot({ pending: two, settings: { writeOnMark: false } });
    expect($('filePending').hidden).toBe(true);
  });

  it('is not shown with no pending key, or for pasted text', async () => {
    await boot();
    expect($('filePending').hidden).toBe(true);
    await boot({ settings: { source: 'text', text: LIST }, pending: two, cache: cache({ name: '', readAt: 0 }) });
    expect($('filePending').hidden).toBe(true);
  });
});

describe('Allow access (FA-5, PO-7, spike check 5)', () => {
  const expired = () => ({ cache: cache({ state: 'expired' }) });

  it('calls requestPermission inside the click, before anything is awaited, in readwrite when writing is on', async () => {
    await boot(expired());
    click('allow');
    expect(handle!.requestPermission).toHaveBeenCalledOnce(); // synchronously: the click's user activation is still alive
    expect(handle!.requestPermission).toHaveBeenCalledWith({ mode: 'readwrite' });
  });

  it('asks for read when writing is off', async () => {
    await boot({ ...expired(), settings: { writeOnMark: false } });
    click('allow');
    expect(handle!.requestPermission).toHaveBeenCalledWith({ mode: 'read' });
  });

  it('granted: sends reread, opens nothing; the new cache arrives through the storage change', async () => {
    await boot(expired());
    click('allow');
    await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith({ type: 'reread' }));
    expect(create).not.toHaveBeenCalled();
    await setLocal({ cache: cache() });
    expect(document.body.dataset.view).toBe('connected');
  });

  it.each(['prompt', 'denied', 'throw'] as const)('%s: opens the MD file tab with ?allow=1', async (grant) => {
    await boot({ ...expired(), grant });
    click('allow');
    await vi.waitFor(() => expect(create).toHaveBeenCalledWith({ url: 'chrome-extension://id/src/options/options.html?allow=1#file' }));
    expect(sendMessage).not.toHaveBeenCalled();
  });
});
