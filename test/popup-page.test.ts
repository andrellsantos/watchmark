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

const countLine = () => $('count');
const strongs = () => [...$('count').querySelectorAll('strong')].map((e) => e.textContent);
const vis = (id: string) => !$(id).closest<HTMLElement>('[data-views]')!.hidden;

describe('popup, on (PO-11, PO-1)', () => {
  it('shows "4 of 9 seen here" with both numbers in <strong>, the switch and the settings button', async () => {
    await boot();
    expect(document.body.dataset.view).toBe('connected');
    expect(countLine().textContent).toBe('4 of 9 seen here');
    expect(strongs()).toEqual(['4', '9']);
    expect($('switch').getAttribute('aria-checked')).toBe('true');
    expect(vis('switch')).toBe(true);
    expect(vis('openSettings')).toBe(true);
    expect(visible()).not.toContain('firstUse');
    expect(visible()).not.toContain('expired');
  });

  it('in Portuguese it reads "4 de 9 já vistos aqui", and the switch is named in Portuguese (LG-4)', async () => {
    await boot({ settings: { language: 'pt-BR' } });
    expect(countLine().textContent).toBe('4 de 9 já vistos aqui');
    expect(strongs()).toEqual(['4', '9']);
    expect($('switch').getAttribute('aria-label')).toBe('Marcação ligada ou desligada');
  });

  it('PO-11: the count follows the session counts while the popup is open', async () => {
    await boot();
    session.counts = { 7: { seen: 5, total: 10 } };
    changed.forEach((l) => l({ counts: { newValue: session.counts } }, 'session'));
    expect(countLine().textContent).toBe('5 of 10 seen here');
    expect(strongs()).toEqual(['5', '10']);
  });

  it('before the page reports it is 0 of 0', async () => {
    await boot({ counts: {} });
    expect(countLine().textContent).toBe('0 of 0 seen here');
  });

  it('a language change while open re-translates the page and the count (LG-3)', async () => {
    await boot();
    expect(document.documentElement.lang).toBe('en-US');
    await setLocal({ settings: { ...DEFAULTS, language: 'pt-BR' } });
    expect(document.documentElement.lang).toBe('pt-BR');
    expect(countLine().textContent).toBe('4 de 9 já vistos aqui');
    expect($('openSettings').getAttribute('aria-label')).toBe('Abrir configurações');
  });

  it('the settings button has the accessible name "Open settings" and opens the options page', async () => {
    await boot();
    expect($('openSettings').tagName).toBe('BUTTON');
    expect($('openSettings').getAttribute('aria-label')).toBe('Open settings');
    click('openSettings');
    expect(openOptionsPage).toHaveBeenCalledOnce();
  });

  it('with pending marks the On view shows no pending line (PO-15)', async () => {
    await boot({ pending: [{ id: 'aaaaaaaaaaa', seen: true, title: 'A' }] });
    expect(document.body.dataset.view).toBe('connected');
    expect(vis('expiredPending')).toBe(false);
    expect(document.body.textContent).not.toContain('waiting to be written');
    expect(countLine().textContent).toBe('4 of 9 seen here');
  });
});

describe('popup, off (PO-12, PO-2)', () => {
  it('PO-2: the switch saves enabled and the popup turns to the off view', async () => {
    await boot();
    click('switch');
    await vi.waitFor(() => expect((local.settings as Settings).enabled).toBe(false));
    await vi.waitFor(() => expect(document.body.dataset.view).toBe('off'));
    expect($('switch').getAttribute('aria-checked')).toBe('false');
  });

  it('"Marking is off", with no digit in the row, and the settings button', async () => {
    await boot({ settings: { enabled: false } });
    expect(document.body.dataset.view).toBe('off');
    expect(countLine().textContent).toBe('Marking is off');
    expect(countLine().textContent).not.toMatch(/\d/);
    expect(countLine().querySelector('strong')).toBeNull();
    expect(vis('openSettings')).toBe(true);
  });

  it('in Portuguese: "Marcação desligada"', async () => {
    await boot({ settings: { enabled: false, language: 'pt-BR' } });
    expect(countLine().textContent).toBe('Marcação desligada');
  });
});

describe('popup, other states (PO-8, PO-13)', () => {
  it('PO-8: a tab that is not YouTube shows "Open YouTube to see your marks" in place of the count', async () => {
    await boot({ url: 'https://example.com/' });
    expect(document.body.dataset.view).toBe('not-youtube');
    expect(countLine().textContent).toBe('Open YouTube to see your marks');
    expect(countLine().querySelector('strong')).toBeNull();
    expect(vis('switch')).toBe(true);
  });

  it('PO-13: first use has no switch; the button and the link open the MD file tab, the link ready to create', async () => {
    await boot({ grant: 'nohandle' });
    expect(document.body.dataset.view).toBe('first-use');
    expect(visible()).toContain('firstUse');
    expect(visible()).not.toContain('switch');
    expect(document.querySelector('[role="switch"]')!.closest<HTMLElement>('[data-views]')!.hidden).toBe(true);
    expect($('firstUseTitle').textContent).toBe('Choose your MD file');
    expect($('firstUseBody').textContent).toBe('It holds the link and title of the videos you have seen.');
    expect($('chooseFile').textContent).toBe('Choose file');
    expect($('createFile').textContent).toBe('Create a new file');
    click('chooseFile');
    click('createFile');
    expect(create.mock.calls.map(([a]) => a.url)).toEqual([
      'chrome-extension://id/src/options/options.html#file',
      'chrome-extension://id/src/options/options.html?create=1#file',
    ]);
  });
});

describe('popup, only the essentials (PO-14)', () => {
  it.each([
    ['connected', {}],
    ['off', { settings: { enabled: false } }],
    ['first-use', { grant: 'nohandle' as const }],
    ['expired', { cache: cache({ state: 'expired' }) }],
  ])('%s: no mode radios, no file row, no reread button', async (view, p) => {
    await boot(p);
    expect(document.body.dataset.view).toBe(view);
    expect(document.querySelector('input[type="radio"], [role="radiogroup"]')).toBeNull();
    for (const id of ['fileRow', 'fileName', 'fileMeta', 'filePending', 'reread']) expect(document.getElementById(id), id).toBeNull();
  });

  it('popup.css makes the popup 280 px wide', () => {
    expect(readFileSync('src/popup/popup.css', 'utf8')).toMatch(/body\s*\{[^}]*width:\s*280px/);
  });
});

describe('popup, access expired (PO-7, PO-15)', () => {
  const at = new Date(2026, 11, 21, 21, 14).getTime();
  const two = [{ id: 'aaaaaaaaaaa', seen: true, title: 'A' }, { id: 'bbbbbbbbbbb', seen: false, title: 'B' }];

  it('PO-7: the title, the body with the formatted date, both buttons and the switch', async () => {
    await boot({ cache: cache({ state: 'expired', readAt: at }) });
    expect(document.body.dataset.view).toBe('expired');
    expect($('expiredTitle').textContent).toBe('Allow the file again');
    expect($('expiredBody').textContent!.replace(/\u202f/g, ' ')).toBe('For now, the last read is used, from yesterday at 9:14 PM.');
    expect($('allow').textContent).toBe('Allow access');
    expect($('another').textContent).toBe('Use another file');
    expect(vis('switch')).toBe(true);
    expect(vis('openSettings')).toBe(false);
    click('another');
    expect(create.mock.calls[0][0].url).toBe('chrome-extension://id/src/options/options.html#file');
  });

  it('in Portuguese', async () => {
    await boot({ settings: { language: 'pt-BR' }, cache: cache({ state: 'expired', readAt: at }) });
    expect($('expiredTitle').textContent).toBe('Libere o arquivo de novo');
    expect($('expiredBody').textContent).toBe('Por enquanto vale a última leitura, de ontem às 21:14.');
    expect($('allow').textContent).toBe('Liberar acesso');
    expect($('another').textContent).toBe('Trocar de arquivo');
  });

  it('FA-9: nothing read from the file says there is no list, not "from 1970-01-01"', async () => {
    await boot({ cache: cache({ state: 'expired', readAt: 0, text: '' }) });
    expect($('expiredBody').textContent).toBe('For now, the page has no list from seen.md.');
  });

  it('PO-15: the pending line shows here, singular and plural, and goes when the list empties', async () => {
    await boot({ pending: two.slice(0, 1), cache: cache({ state: 'expired' }) });
    expect(vis('expiredPending')).toBe(true);
    expect($('expiredPending').hidden).toBe(false);
    expect($('expiredPending').textContent).toBe('1 mark waiting to be written to seen.md');
    await setLocal({ pending: two });
    expect($('expiredPending').textContent).toBe('2 marks waiting to be written to seen.md');
    await setLocal({ pending: [] });
    expect($('expiredPending').hidden).toBe(true);
    expect($('expiredPending').textContent).toBe('');
  });

  it('says "your list" with no file name, and is hidden while writing is off or for another source', async () => {
    await boot({ pending: two, cache: cache({ name: '', state: 'expired' }) });
    expect($('expiredPending').textContent).toBe('2 marks waiting to be written to your list');
    await boot({ pending: two, settings: { writeOnMark: false }, cache: cache({ state: 'expired' }) });
    expect($('expiredPending').hidden).toBe(true);
    await boot({ pending: two, cache: cache() });
    expect($('expiredPending').hidden).toBe(true);
  });

  it('the file name goes in with textContent, never as markup (SP-2)', async () => {
    await boot({ cache: cache({ state: 'expired', readAt: 0, text: '', name: '<img src=x onerror=alert(1)>.md' }), pending: two });
    expect(document.querySelector('img')).toBeNull();
    expect($('expiredBody').textContent).toContain('<img src=x onerror=alert(1)>.md');
    expect($('expiredPending').textContent).toContain('<img');
  });
});

describe('Allow access (FA-5, D-18, PO-7, spike check 5)', () => {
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
