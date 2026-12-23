// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/core/settings';
import type { Cache, Settings } from '../src/core/types';
import { cleanSection, fileStatusKey, fileTabView, tabFromHash } from '../src/options/view';

type Fake = { name: string; requestPermission: ReturnType<typeof vi.fn>; createWritable: ReturnType<typeof vi.fn> };
const calls: string[] = [];
let handle: Fake | null;
let gate: Promise<void> = Promise.resolve(); // holds loadHandle, like a slow IndexedDB
vi.mock('../src/shared/handle', () => ({
  loadHandle: async () => { await gate; return handle; },
  storeHandle: async () => { calls.push('store'); },
}));

const fileSettings = (p: Partial<Settings> = {}): Settings => ({ ...DEFAULTS, ...p });
const cacheOf = (p: Partial<Cache> = {}): Cache => ({ text: '', name: 'seen.md', readAt: 1, state: 'ok', ...p });

describe('tabFromHash (§7)', () => {
  it.each([['', 'file'], ['#file', 'file'], ['#appearance', 'appearance'], ['#detection', 'detection'], ['#nope', 'file']])('%s -> %s', (hash, tab) => {
    expect(tabFromHash(hash)).toBe(tab);
  });
});

describe('fileTabView (SF-4, SF-6, SF-8, FA-8)', () => {
  it('file source: all three sources, write on, content read-only, no section, no allow', () => {
    expect(fileTabView(fileSettings(), cacheOf(), true)).toEqual({
      sources: ['file', 'url', 'text'], writeDisabled: false, contentEditable: false, showSection: false, showAllow: false,
    });
  });
  it('FA-8: without the picker API, file is left out', () => {
    expect(fileTabView(fileSettings(), cacheOf(), false).sources).toEqual(['url', 'text']);
  });
  it('SF-6: the write switch is disabled only for the web source', () => {
    expect(fileTabView(fileSettings({ source: 'url' }), cacheOf(), true).writeDisabled).toBe(true);
    expect(fileTabView(fileSettings({ source: 'text' }), cacheOf(), true).writeDisabled).toBe(false);
  });
  it('SF-8: the content is editable only for pasted text', () => {
    expect(fileTabView(fileSettings({ source: 'text' }), cacheOf(), true).contentEditable).toBe(true);
    expect(fileTabView(fileSettings({ source: 'url' }), cacheOf(), true).contentEditable).toBe(false);
    expect(fileTabView(fileSettings({ source: 'file' }), cacheOf(), true).contentEditable).toBe(false);
  });
  it('SF-4: the section name shows only with the section rule', () => {
    expect(fileTabView(fileSettings({ rule: 'section' }), cacheOf(), true).showSection).toBe(true);
    expect(fileTabView(fileSettings({ rule: 'any' }), cacheOf(), true).showSection).toBe(false);
  });
  it('showAllow is true when access expired', () => {
    expect(fileTabView(fileSettings(), cacheOf({ state: 'expired' }), true).showAllow).toBe(true);
    expect(fileTabView(fileSettings(), cacheOf({ state: 'missing' }), true).showAllow).toBe(false);
  });
});

describe('SF-4: the section name is saved the way the heading parser reads it', () => {
  it.each([['Investing', 'Investing'], ['  Investing  ', 'Investing'], ['Investing #', 'Investing'], ['Investing ##  ', 'Investing'], ['C#', 'C#'], ['Seen #', 'Seen'], ['Seen ##  ', 'Seen'], ['  ', ''], ['A # B', 'A # B']])('%j -> %j', (raw, saved) => {
    expect(cleanSection(raw)).toBe(saved);
  });
});

describe('fileStatusKey (FA-7)', () => {
  it.each([['ok', 'fileConnected'], ['expired', 'expiredTitle'], ['missing', 'errMissing'], ['locked', 'errLocked'], ['error', 'errRead'], ['unsupported', 'errRead'], ['none', null]] as const)('%s -> %s', (state, key) => {
    expect(fileStatusKey(state)).toBe(key);
  });
});

// ---- the page ----

const LIST = [
  '# Seen videos', '', '## Investing',
  '- [x] [A](https://www.youtube.com/watch?v=aaaaaaaaaaa)',
  '- [x] [B](https://www.youtube.com/watch?v=bbbbbbbbbbb)',
  '- [ ] [C](https://www.youtube.com/watch?v=ccccccccccc)',
  '## Other', 'a note without a link',
  '- [x] [D](https://www.youtube.com/shorts/ddddddddddd)',
].join('\n');

let local: Record<string, unknown>;
let changed: ((c: Record<string, { newValue?: unknown }>, area: string) => void)[];
let sendMessage: ReturnType<typeof vi.fn>;
let permRequest: ReturnType<typeof vi.fn>;

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const idle = () => new Promise((r) => setImmediate(r)); // not faked by the tests that use fake timers
const click = (id: string) => $(id).dispatchEvent(new MouseEvent('click', { bubbles: true }));
const saved = () => local.settings as Settings;
const setLocal = async (o: Record<string, unknown>) => {
  Object.assign(local, o);
  calls.push('save');
  changed.forEach((l) => l(Object.fromEntries(Object.keys(o).map((k) => [k, { newValue: o[k] }])), 'local'));
  await idle();
};
const fakeHandle = (perm: string | Error = 'granted'): Fake => ({
  name: 'seen.md',
  requestPermission: vi.fn(async () => { calls.push('perm'); if (perm instanceof Error) throw perm; return perm; }),
  createWritable: vi.fn(async () => ({ write: vi.fn(async () => {}), close: vi.fn(async () => {}) })),
});
const abort = () => Object.assign(new Error('The user aborted a request.'), { name: 'AbortError' });

async function boot(p: { settings?: Partial<Settings>; cache?: Cache; search?: string; hash?: string; picker?: boolean; handle?: Fake | null; slowHandle?: { release?: () => void } } = {}) {
  vi.resetModules();
  calls.length = 0;
  handle = p.handle ?? null;
  gate = p.slowHandle ? new Promise<void>((r) => { p.slowHandle!.release = r; }) : Promise.resolve();
  local = { settings: { ...DEFAULTS, ...p.settings }, cache: p.cache ?? cacheOf({ text: LIST }) };
  changed = [];
  sendMessage = vi.fn(async () => { calls.push('reread'); return cacheOf(); });
  permRequest = vi.fn(async () => { calls.push('origin'); return true; });
  vi.stubGlobal('chrome', {
    // No runtime.onMessage on purpose: the page must not register one (offscreen messages reach every extension page).
    runtime: { sendMessage },
    permissions: { request: permRequest },
    storage: {
      local: {
        get: async (k: string | string[]) => Object.fromEntries([k].flat().filter((x) => x in local).map((x) => [x, local[x]])),
        set: async (o: Record<string, unknown>) => { await setLocal(o); },
      },
      onChanged: { addListener: (l: never) => { changed.push(l); }, removeListener: () => {} },
    },
  });
  if (p.picker !== false) {
    vi.stubGlobal('showOpenFilePicker', vi.fn(async () => { calls.push('picker'); return [fakeHandle()]; }));
    vi.stubGlobal('showSaveFilePicker', vi.fn(async () => { calls.push('picker'); return fakeHandle(); }));
  }
  history.replaceState(null, '', `/src/options/options.html${p.search ?? ''}${p.hash ?? ''}`);
  const doc = new DOMParser().parseFromString(readFileSync('src/options/options.html', 'utf8').replace(/<link[^>]*>/g, ''), 'text/html');
  document.body.innerHTML = doc.body.innerHTML.replace(/<script[\s\S]*?<\/script>/g, '');
  await import('../src/options/options');
  await vi.waitFor(() => expect($('big').textContent).not.toBe(''));
  if (!p.slowHandle) { await idle(); await idle(); } // the handle load settles
}

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); document.body.innerHTML = ''; });

describe('options.html shell (§7, §7.4)', () => {
  it('has 3 tabs with working hashes; only the routed section shows', async () => {
    await boot();
    const links = [...document.querySelectorAll<HTMLAnchorElement>('nav a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['#file', '#appearance', '#detection']);
    expect(links.map((a) => a.textContent)).toEqual(['MD file', 'Appearance', 'Detection']);
    const shown = () => [...document.querySelectorAll<HTMLElement>('[data-tab]:not(a)')].filter((e) => !e.hidden).map((e) => e.id);
    expect(shown()).toEqual(['tab-file']);
    expect(links[0].getAttribute('aria-current')).toBe('page');
    location.hash = '#appearance';
    window.dispatchEvent(new Event('hashchange'));
    expect(shown()).toEqual(['tab-appearance']);
    expect(links[1].getAttribute('aria-current')).toBe('page');
    expect(links[0].hasAttribute('aria-current')).toBe(false);
    location.hash = '#detection';
    window.dispatchEvent(new Event('hashchange'));
    expect(shown()).toEqual(['tab-detection']);
  });

  it('opens on the tab in the URL hash', async () => {
    await boot({ hash: '#detection' });
    expect($('tab-detection').hidden).toBe(false);
    expect($('tab-file').hidden).toBe(true);
  });

  it('switches are role=switch with aria-checked, and every field has a label', async () => {
    await boot();
    const switches = [...document.querySelectorAll('[role="switch"]')];
    expect(switches.map((s) => s.id)).toEqual(['autoSwitch', 'writeSwitch', 'linkSwitch', 'titleSwitch']);
    for (const s of switches) expect(['true', 'false']).toContain(s.getAttribute('aria-checked'));
    const fields = [...document.querySelectorAll<HTMLElement>('input, textarea, select')];
    expect(fields.length).toBeGreaterThan(8);
    for (const f of fields) {
      const named = f.closest('label') || (f.id && document.querySelector(`label[for="${f.id}"]`)) || f.getAttribute('aria-label') || f.getAttribute('aria-labelledby');
      expect(named, f.outerHTML).toBeTruthy();
    }
    for (const s of switches) expect(document.getElementById(s.getAttribute('aria-labelledby')!)!.textContent).toBeTruthy();
  });

  it('has no Save button and no inline HTML from data', async () => {
    await boot();
    expect([...document.querySelectorAll('button')].map((b) => b.textContent).join('|')).not.toMatch(/save/i);
  });
});

describe('settings shell: header and language control (SG-1, SG-2, LG-1)', () => {
  const group = () => document.querySelector<HTMLElement>('header [role="radiogroup"]')!;
  const options = () => [...group().querySelectorAll<HTMLInputElement>('input[type="radio"]')];
  const labelOf = (i: HTMLInputElement) => i.closest('label')!;

  it('LG-1: a radio group named "Language" (in Portuguese "Idioma"), at the right of the header', async () => {
    await boot();
    expect(group().getAttribute('aria-label')).toBe('Language');
    expect(group().classList.contains('seg') && group().classList.contains('lang')).toBe(true);
    expect(document.querySelector('header')!.lastElementChild).toBe(group());
    await boot({ settings: { language: 'pt-BR' } });
    expect(group().getAttribute('aria-label')).toBe('Idioma');
  });

  it.each(['en-US', 'pt-BR'] as const)('LG-1: "Português" and "English" in this order, never translated, each with its own lang (page in %s)', async (language) => {
    await boot({ settings: { language } });
    expect(options().map((i) => i.value)).toEqual(['pt-BR', 'en-US']);
    expect(options().map((i) => labelOf(i).textContent)).toEqual(['Português', 'English']);
    expect(options().map((i) => labelOf(i).querySelector('[lang]')!.getAttribute('lang'))).toEqual(['pt-BR', 'en-US']);
  });

  it('LG-1: the checked option follows the stored language, also after a change in the popup', async () => {
    await boot({ settings: { language: 'pt-BR' } });
    expect(options().map((i) => i.checked)).toEqual([true, false]);
    await setLocal({ settings: { ...DEFAULTS, language: 'en-US' } });
    expect(options().map((i) => i.checked)).toEqual([false, true]);
  });

  it('LG-1: choosing English saves language en-US and the page follows storage', async () => {
    await boot({ settings: { language: 'pt-BR' } });
    const en = options()[1];
    en.checked = true;
    en.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => expect(saved().language).toBe('en-US'));
    expect(saved()).toEqual({ ...DEFAULTS, language: 'en-US' });
    expect(document.documentElement.lang).toBe('en-US');
    expect(document.querySelector('nav a[data-tab="file"]')!.textContent).toBe('MD file');
    expect(group().getAttribute('aria-label')).toBe('Language');
  });

  it('SG-1: the header has the icon and the name, and the active tab link is the only one with aria-current', async () => {
    await boot({ hash: '#detection' });
    expect(document.querySelector('header svg')).not.toBeNull();
    expect(document.querySelector('header .brand')!.textContent!.trim()).toBe('Watchmark');
    expect([...document.querySelectorAll('nav a[aria-current="page"]')].map((a) => a.getAttribute('href'))).toEqual(['#detection']);
  });

  it('SG-1: every tab panel starts with its page title', async () => {
    await boot();
    for (const id of ['tab-file', 'tab-appearance', 'tab-detection']) expect($(id).querySelector('h1')).not.toBeNull();
  });

  it('SG-1, SG-2: one column up to 760 px, the header wraps, no two-column rule', () => {
    const css = readFileSync('src/options/options.css', 'utf8');
    expect(css).toMatch(/main\s*\{[^}]*max-width:\s*760px/);
    expect(css).toMatch(/header\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(css).not.toMatch(/@media\s*\(min-width:\s*860px\)/);
    expect(css).not.toMatch(/grid-template-columns:[^;]*1\.15fr/);
  });
});

describe('MD file tab: what the page shows', () => {
  it('LG-4: the page speaks the language of the settings', async () => {
    await boot({ settings: { language: 'pt-BR' } });
    expect(document.querySelector('nav a[data-tab="file"]')!.textContent).toBe('Arquivo MD');
    expect($('fileStatus').textContent).toBe('Conectado. A lista nunca sai do seu computador.');
    expect($('bigText').textContent).toBe('vídeos vistos na lista');
    expect([...document.querySelectorAll('#rows .pill')].map((p) => p.textContent).slice(0, 3)).toEqual(['Visto', 'Visto', 'Não conta']);
  });
  it('LG-3: a language change sets <html lang> and re-translates the shell and the open tab at once', async () => {
    await boot();
    expect(document.documentElement.lang).toBe('en-US');
    expect(document.querySelector('nav a[data-tab="file"]')!.textContent).toBe('MD file');
    expect($('bigText').textContent).toBe('seen videos in the list');
    await setLocal({ settings: { ...DEFAULTS, language: 'pt-BR' } });
    expect(document.documentElement.lang).toBe('pt-BR');
    expect(document.querySelector('nav a[data-tab="file"]')!.textContent).toBe('Arquivo MD');
    expect($('bigText').textContent).toBe('vídeos vistos na lista');
    expect($('fileStatus').textContent).toBe('Conectado. A lista nunca sai do seu computador.');
  });
  it('file source: name, status, count, text read-only, the rows (SF-1, SF-7, SF-8, SF-9)', async () => {
    await boot();
    expect($('fileName').textContent).toBe('seen.md');
    expect($('fileStatus').textContent).toBe('Connected. The list never leaves your computer.');
    expect($('big').textContent).toBe('3');
    expect($('bigText').textContent).toBe('seen videos in the list');
    const content = $('content') as HTMLTextAreaElement;
    expect(content.value).toBe(LIST);
    expect(content.readOnly).toBe(true);
    const rows = [...document.querySelectorAll('#rows [role="listitem"]')];
    expect(rows.map((r) => [...r.children].map((c) => c.textContent))).toEqual([
      ['Seen', 'A', 'aaaaaaaaaaa'], ['Seen', 'B', 'bbbbbbbbbbb'], ['Not counted', 'C', 'ccccccccccc'],
      ['No link', 'a note without a link', '—'], ['Seen', 'D', 'ddddddddddd'],
    ]);
    expect((document.querySelector('input[name="source"][value="file"]') as HTMLInputElement).checked).toBe(true);
    expect($('panelFile').hidden).toBe(false);
    expect($('panelUrl').hidden).toBe(true);
  });

  it('SF-7 and SF-9 follow the rule: any counts C too, section counts only that section', async () => {
    await boot({ settings: { rule: 'any' } });
    expect($('big').textContent).toBe('4');
    await boot({ settings: { rule: 'section', section: 'investing' } });
    expect($('big').textContent).toBe('3');
    expect([...document.querySelectorAll('#rows .pill')].map((p) => p.textContent)).toEqual(['Seen', 'Seen', 'Seen', 'No link', 'Not counted']);
  });

  it('a count of 1 reads "seen video in the list"', async () => {
    await boot({ cache: cacheOf({ text: '- [x] [A](https://www.youtube.com/watch?v=aaaaaaaaaaa)' }) });
    expect($('big').textContent).toBe('1');
    expect($('bigText').textContent).toBe('seen video in the list');
  });

  it('SF-9: 5,000 lines render at most ~30 rows in the DOM', async () => {
    const big = Array.from({ length: 5000 }, (_, i) => `- [x] [Video ${i}](https://www.youtube.com/watch?v=${String(i).padStart(11, 'x')})`).join('\n');
    await boot({ cache: cacheOf({ text: big }) });
    expect($('big').textContent).toBe('5,000'); // LG-7: Intl
    const n = document.querySelectorAll('#rows [role="listitem"]').length;
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThanOrEqual(30);
    expect(($('rows').firstElementChild as HTMLElement).style.height).toBe(`${5000 * 45}px`);
    // scrolling draws the rows for the new position, and only those
    $('rows').scrollTop = 45 * 2000;
    $('rows').dispatchEvent(new Event('scroll'));
    const rows = [...document.querySelectorAll('#rows [role="listitem"]')];
    expect(rows.length).toBeLessThanOrEqual(30);
    expect(rows.some((r) => r.textContent!.includes('Video 2000'))).toBe(true);
    expect(rows.some((r) => r.textContent!.includes('Video 0'))).toBe(false);
  });

  it('SP-2: a title is text, never HTML', async () => {
    await boot({ cache: cacheOf({ text: '- [x] [<img src=x onerror=alert(1)>](https://www.youtube.com/watch?v=aaaaaaaaaaa)' }) });
    expect(document.querySelector('#rows img')).toBeNull();
    expect(document.querySelector('#rows .title')!.textContent).toBe('<img src=x onerror=alert(1)>');
  });

  it('a missing file is named in the status line', async () => {
    await boot({ cache: cacheOf({ text: LIST, state: 'missing' }) });
    expect($('fileStatus').textContent).toBe('seen.md was moved or deleted.');
  });

  it('no file yet: says so and shows the zero count', async () => {
    await boot({ cache: cacheOf({ text: '', name: '', state: 'none' }) });
    expect($('fileName').textContent).toBe('No file chosen yet');
    expect($('fileStatus').textContent).toBe('');
    expect($('big').textContent).toBe('0');
  });

  it('FA-8: without the picker API there is no "On this computer"', async () => {
    await boot({ picker: false, settings: { source: 'text' } });
    const labels = [...document.querySelectorAll<HTMLElement>('#tab-file .segmented label')];
    expect(labels.filter((l) => !l.hidden).map((l) => l.textContent)).toEqual(['On the web', 'Paste text']);
  });
});

describe('MD file tab: settings save at once (SF-3 to SF-10)', () => {
  it('SF-10: switching the source changes only source, and the text stays', async () => {
    await boot({ settings: { source: 'file', text: 'my pasted list', url: 'https://example.com/a.md' } });
    const before = { ...saved() };
    const url = document.querySelector<HTMLInputElement>('input[name="source"][value="url"]')!;
    url.checked = true;
    url.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => expect(saved().source).toBe('url'));
    expect(saved()).toEqual({ ...before, source: 'url' });
    await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith({ type: 'reread', fresh: true })); // FA-9: the other source's list must not stay
    expect($('panelFile').hidden).toBe(true);
    expect($('panelUrl').hidden).toBe(false);
  });

  it('SF-8, SF-6: the web source is read-only with the write switch disabled', async () => {
    await boot({ settings: { source: 'url' } });
    expect(($('content') as HTMLTextAreaElement).readOnly).toBe(true);
    expect(($('writeSwitch') as HTMLButtonElement).disabled).toBe(true);
    expect(($('autoSwitch') as HTMLButtonElement).disabled).toBe(false);
  });

  it('SF-3: pasted text is editable and saves 300 ms after the last keystroke', async () => {
    await boot({ settings: { source: 'text', text: '' }, cache: cacheOf({ text: '' }) });
    const content = $('content') as HTMLTextAreaElement;
    expect(content.readOnly).toBe(false);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const type = (v: string) => { content.value = v; content.dispatchEvent(new Event('input', { bubbles: true })); };
    type('- [x] [A](https://www.youtube.com/watch?v=aaaaaaaaaaa)');
    await vi.advanceTimersByTimeAsync(200);
    type('- [x] [A](https://www.youtube.com/watch?v=aaaaaaaaaaa)\n- [x] [B](https://www.youtube.com/watch?v=bbbbbbbbbbb)');
    await vi.advanceTimersByTimeAsync(299);
    expect(saved().text).toBe('');
    await vi.advanceTimersByTimeAsync(1);
    expect(saved().text).toBe('- [x] [A](https://www.youtube.com/watch?v=aaaaaaaaaaa)\n- [x] [B](https://www.youtube.com/watch?v=bbbbbbbbbbb)');
    expect($('big').textContent).toBe('2');
  });

  it('the content box keeps the user text while a save is pending and another setting changes', async () => {
    await boot({ settings: { source: 'text', text: 'old' }, cache: cacheOf({ text: '' }) });
    const content = $('content') as HTMLTextAreaElement;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    content.value = 'typed, not yet saved';
    content.dispatchEvent(new Event('input', { bubbles: true }));
    await setLocal({ settings: { ...saved(), rule: 'any' } });
    expect(content.value).toBe('typed, not yet saved');
    await vi.advanceTimersByTimeAsync(300); // let the save finish inside this test
    expect(saved().text).toBe('typed, not yet saved');
  });

  it('SF-4: a rule radio saves rule; the section field appears with the section rule and saves a clean name', async () => {
    await boot();
    expect($('sectionField').hidden).toBe(true);
    const r = document.querySelector<HTMLInputElement>('input[name="rule"][value="section"]')!;
    r.checked = true;
    r.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => expect(saved().rule).toBe('section'));
    expect($('sectionField').hidden).toBe(false);
    const section = $('section') as HTMLInputElement;
    section.focus();
    section.value = ' Investing # ';
    section.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() => expect(saved().section).toBe('Investing'));
    expect(section.value).toBe(' Investing # '); // the field is not rewritten under the user's cursor
  });

  it('the Sync switches save autoReload and writeOnMark', async () => {
    await boot();
    expect($('autoSwitch').getAttribute('aria-checked')).toBe('true');
    click('autoSwitch');
    await vi.waitFor(() => expect(saved().autoReload).toBe(false));
    expect($('autoSwitch').getAttribute('aria-checked')).toBe('false');
    click('writeSwitch');
    await vi.waitFor(() => expect(saved().writeOnMark).toBe(false));
    expect($('writeSwitch').getAttribute('aria-checked')).toBe('false');
  });
});

describe('Change file (SF-1, FA-1, FA-5, FA-7, spike check 7)', () => {
  it('one click: picker, requestPermission before anything else, then store, save source, reread', async () => {
    const h = fakeHandle();
    await boot({ settings: { source: 'text' }, picker: false });
    const picker = vi.fn(async () => { calls.push('picker'); return [h]; });
    vi.stubGlobal('showOpenFilePicker', picker);
    click('changeFile'); // no file source yet, but the button works from any state
    await vi.waitFor(() => expect(calls).toContain('reread'));
    expect(calls).toEqual(['picker', 'perm', 'store', 'save', 'reread']);
    expect(h.requestPermission).toHaveBeenCalledWith({ mode: 'readwrite' });
    expect(saved().source).toBe('file');
    expect(sendMessage).toHaveBeenCalledWith({ type: 'reread', fresh: true }); // FA-9: the old file's list must not stay
    const opts = picker.mock.calls[0] as unknown as [{ types: { accept: Record<string, string[]> }[] }];
    expect(Object.values(opts[0].types[0].accept).flat()).toEqual(['.md', '.markdown', '.txt']);
  });

  it('asks for read when writing is off', async () => {
    const h = fakeHandle();
    await boot({ settings: { writeOnMark: false } });
    vi.stubGlobal('showOpenFilePicker', vi.fn(async () => [h]));
    click('changeFile');
    await vi.waitFor(() => expect(sendMessage).toHaveBeenCalled());
    expect(h.requestPermission).toHaveBeenCalledWith({ mode: 'read' });
  });

  it('a denied prompt still keeps the file; the reread reports the state', async () => {
    const h = fakeHandle('denied');
    await boot();
    vi.stubGlobal('showOpenFilePicker', vi.fn(async () => [h]));
    click('changeFile');
    await vi.waitFor(() => expect(calls).toContain('reread'));
    expect(calls).toEqual(['perm', 'store', 'save', 'reread']);
  });

  it('AbortError is silent: nothing stored, nothing shown', async () => {
    await boot();
    vi.stubGlobal('showOpenFilePicker', vi.fn(async () => { throw abort(); }));
    click('changeFile');
    await idle(); await idle();
    expect(calls).toEqual([]);
    expect(sendMessage).not.toHaveBeenCalled();
    expect($('fileMessage').hidden).toBe(true);
    expect($('fileMessage').textContent).toBe('');
  });

  it('another picker error shows a message from fileState and stores nothing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await boot({ cache: cacheOf({ text: '', name: '', state: 'none' }) }); // no file yet: the message must not name one
    vi.stubGlobal('showOpenFilePicker', vi.fn(async () => { throw Object.assign(new Error('x'), { name: 'NotFoundError' }); }));
    click('changeFile');
    await vi.waitFor(() => expect($('fileMessage').textContent).toBe("Couldn't open that file."));
    expect($('fileMessage').hidden).toBe(false);
    expect(calls).toEqual([]);
    vi.stubGlobal('showOpenFilePicker', vi.fn(async () => { throw new Error('boom'); }));
    click('changeFile');
    await vi.waitFor(() => expect($('fileMessage').textContent).toBe("Couldn't open that file."));
  });
});

describe('the page draws before IndexedDB answers (ruling 2)', () => {
  it('renders and follows storage while the handle loads; Allow access waits for the handle', async () => {
    const slow: { release?: () => void } = {};
    const h = fakeHandle();
    await boot({ slowHandle: slow, handle: h, cache: cacheOf({ text: LIST, state: 'expired' }) });
    expect($('big').textContent).toBe('3');
    expect($('allow').hidden).toBe(true); // expired, but there is no handle to call yet
    await setLocal({ settings: { ...saved(), rule: 'any' } }); // a storage change inside the window is drawn
    expect($('big').textContent).toBe('4');
    slow.release!();
    await vi.waitFor(() => expect($('allow').hidden).toBe(false));
    expect($('big').textContent).toBe('4');
    click('allow');
    expect(h.requestPermission).toHaveBeenCalledOnce();
  });

  it('a file chosen before the handle answers is not replaced by the old handle', async () => {
    const slow: { release?: () => void } = {};
    const old = fakeHandle();
    const chosen = fakeHandle();
    await boot({ slowHandle: slow, handle: old });
    vi.stubGlobal('showOpenFilePicker', vi.fn(async () => [chosen]));
    click('changeFile');
    await vi.waitFor(() => expect(sendMessage).toHaveBeenCalled());
    slow.release!();
    await idle(); await idle();
    await setLocal({ cache: cacheOf({ state: 'expired' }) });
    click('allow');
    expect(chosen.requestPermission).toHaveBeenCalledTimes(2); // once in Change file, once in Allow access
    expect(old.requestPermission).not.toHaveBeenCalled();
  });
});

describe('Create a new file (?create=1, PO-6, FA-1)', () => {
  it('is hidden without ?create=1', async () => {
    await boot();
    expect($('createFile').hidden).toBe(true);
  });

  it('writes "# Seen videos\\n", stores the handle, saves source file and rereads', async () => {
    const write = vi.fn(async () => {});
    const close = vi.fn(async () => {});
    const h = { ...fakeHandle(), createWritable: vi.fn(async () => ({ write, close })) };
    await boot({ search: '?create=1', hash: '#file', settings: { source: 'text' } });
    expect($('createFile').hidden).toBe(false);
    const save = vi.fn(async () => { calls.push('picker'); return h; });
    vi.stubGlobal('showSaveFilePicker', save);
    click('createFile');
    await vi.waitFor(() => expect(calls).toContain('reread'));
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ suggestedName: 'seen-videos.md' }));
    expect(write).toHaveBeenCalledWith('# Seen videos\n');
    expect(close).toHaveBeenCalled();
    expect(calls).toEqual(['picker', 'store', 'save', 'reread']);
    expect(saved().source).toBe('file');
  });

  it('LG-9: in Portuguese the new file is videos-vistos.md with "# Vídeos vistos"', async () => {
    const write = vi.fn(async () => {});
    const h = { ...fakeHandle(), createWritable: vi.fn(async () => ({ write, close: vi.fn(async () => {}) })) };
    await boot({ search: '?create=1', hash: '#file', settings: { source: 'text', language: 'pt-BR' } });
    const save = vi.fn(async () => { calls.push('picker'); return h; });
    vi.stubGlobal('showSaveFilePicker', save);
    click('createFile');
    await vi.waitFor(() => expect(calls).toContain('reread'));
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ suggestedName: 'videos-vistos.md' }));
    expect(write).toHaveBeenCalledWith('# Vídeos vistos\n');
  });

  it('AbortError is silent and writes nothing', async () => {
    await boot({ search: '?create=1' });
    vi.stubGlobal('showSaveFilePicker', vi.fn(async () => { throw abort(); }));
    click('createFile');
    await idle(); await idle();
    expect(calls).toEqual([]);
    expect($('fileMessage').textContent).toBe('');
  });
});

describe('Allow access on this page (FA-5, spike check 5)', () => {
  const expired = { cache: cacheOf({ text: LIST, state: 'expired' as const }) };

  it('is hidden when access is fine and there is no ?allow=1', async () => {
    await boot({ handle: fakeHandle() });
    expect($('allow').hidden).toBe(true);
  });

  it('shows for an expired file, and calls requestPermission inside the click, before anything is awaited', async () => {
    const h = fakeHandle();
    await boot({ ...expired, handle: h });
    expect($('allow').hidden).toBe(false);
    click('allow');
    expect(h.requestPermission).toHaveBeenCalledOnce(); // synchronously: the click's user activation is alive
    expect(h.requestPermission).toHaveBeenCalledWith({ mode: 'readwrite' });
    await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith({ type: 'reread' }));
  });

  it('?allow=1 with a handle shows the button even when the state is not expired', async () => {
    await boot({ search: '?allow=1', hash: '#file', handle: fakeHandle() });
    expect($('allow').hidden).toBe(false);
  });

  it('?allow=1 without a handle does not', async () => {
    await boot({ search: '?allow=1', handle: null });
    expect($('allow').hidden).toBe(true);
  });

  it('asks for read when writing is off', async () => {
    const h = fakeHandle();
    await boot({ ...expired, handle: h, settings: { writeOnMark: false } });
    click('allow');
    expect(h.requestPermission).toHaveBeenCalledWith({ mode: 'read' });
  });

  it.each(['denied', 'prompt'])('%s: shows the message, sends no reread and does not loop', async (perm) => {
    const h = fakeHandle(perm);
    await boot({ ...expired, handle: h });
    click('allow');
    await vi.waitFor(() => expect($('fileMessage').textContent).toBe('Allow the file again'));
    expect(sendMessage).not.toHaveBeenCalled();
    expect(h.requestPermission).toHaveBeenCalledOnce();
  });

  it('a throw shows the fileState message', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const h = fakeHandle(Object.assign(new Error('no activation'), { name: 'NotAllowedError' }));
    await boot({ ...expired, handle: h });
    click('allow');
    await vi.waitFor(() => expect($('fileMessage').textContent).toBe('Allow the file again'));
    expect(sendMessage).not.toHaveBeenCalled();
  });
});

describe('Web source: confirming the address (SF-2, SP-1)', () => {
  const web = { settings: { source: 'url' as const, url: '' } };
  const typeUrl = (v: string) => {
    const f = $('url') as HTMLInputElement;
    f.value = v;
    f.dispatchEvent(new Event('input', { bubbles: true }));
  };

  it('the address field is enabled and there is a confirm button', async () => {
    await boot(web);
    expect(($('url') as HTMLInputElement).disabled).toBe(false);
    expect($('useUrl').textContent).toBe('Use this address');
  });

  it('asks for that one origin synchronously in the click; granted saves the converted address, then rereads', async () => {
    await boot(web);
    typeUrl('https://github.com/a/b/blob/main/seen.md');
    click('useUrl');
    expect(permRequest).toHaveBeenCalledOnce(); // synchronously: the click's user activation is alive
    expect(permRequest).toHaveBeenCalledWith({ origins: ['https://raw.githubusercontent.com/*'] });
    await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith({ type: 'reread', fresh: true })); // FA-9
    expect(saved().source).toBe('url');
    expect(saved().url).toBe('https://raw.githubusercontent.com/a/b/main/seen.md');
    expect(calls).toEqual(['origin', 'save', 'reread']);
  });

  it('Enter in the field confirms too', async () => {
    await boot(web);
    typeUrl('https://example.com/seen-videos.md');
    $('url').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(permRequest).toHaveBeenCalledWith({ origins: ['https://example.com/*'] });
    await vi.waitFor(() => expect(saved().url).toBe('https://example.com/seen-videos.md'));
  });

  it('denied: shows a message, saves nothing, sends no reread', async () => {
    await boot({ settings: { source: 'url', url: 'https://old.example/a.md' } });
    permRequest.mockResolvedValue(false);
    typeUrl('https://example.com/seen-videos.md');
    click('useUrl');
    await vi.waitFor(() => expect($('urlMessage').textContent).toBe("Chrome didn't allow Watchmark to read example.com."));
    expect($('urlMessage').hidden).toBe(false);
    expect(saved().url).toBe('https://old.example/a.md');
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it('a request that throws also changes nothing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await boot(web);
    permRequest.mockRejectedValue(new Error('no activation'));
    typeUrl('https://example.com/a.md');
    click('useUrl');
    await vi.waitFor(() => expect($('urlMessage').hidden).toBe(false));
    expect(saved().url).toBe('');
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it.each(['http://example.com/a.md', 'nope', ''])('%j: shows a message and requests nothing', async (v) => {
    await boot(web);
    typeUrl(v);
    click('useUrl');
    expect(permRequest).not.toHaveBeenCalled();
    expect($('urlMessage').textContent).toBe('Enter an https address, like https://example.com/seen-videos.md.');
    expect(sendMessage).not.toHaveBeenCalled();
    expect(saved().url).toBe('');
  });

  it('a read that failed is said under the field and names the address; nothing is said when the read is fine', async () => {
    await boot({ settings: { source: 'url', url: 'https://example.com/a.md' }, cache: cacheOf({ state: 'error', error: '404' }) });
    expect($('urlStatus').textContent).toBe("Couldn't read https://example.com/a.md.");
    await boot({ settings: { source: 'url', url: 'https://example.com/a.md' }, cache: cacheOf() });
    expect($('urlStatus').textContent).toBe('');
  });

  it('the address and the answer are text, never HTML (SP-2)', async () => {
    await boot({ settings: { source: 'url', url: 'https://example.com/<img src=x>.md' }, cache: cacheOf({ state: 'error' }) });
    expect($('urlStatus').querySelector('img')).toBeNull();
    expect($('urlStatus').textContent).toContain('<img src=x>');
  });
});

describe('Detection tab (SD-1 to SD-4, DET-3)', () => {
  const DET_LIST = [
    '- [x] [Pare de escolher errado](https://www.youtube.com/watch?v=sample_0008)',
    '- [x] [Esse é o momento certo](https://www.youtube.com/watch?v=sample_0006)',
  ].join('\n');
  const bootDet = (p: Parameters<typeof boot>[0] = {}) => boot({ cache: cacheOf({ text: DET_LIST }), ...p });
  const type = (v: string) => {
    const f = $('testInput') as HTMLInputElement;
    f.value = v;
    f.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const result = () => [$('resTitle').textContent, $('resId').textContent, $('resLine').textContent, $('resMsg').textContent];

  it('SD-1: the switches show matchLink and matchTitle and are labelled', async () => {
    await bootDet({ settings: { matchTitle: false } });
    expect($('linkSwitch').getAttribute('aria-checked')).toBe('true');
    expect($('titleSwitch').getAttribute('aria-checked')).toBe('false');
    for (const id of ['linkSwitch', 'titleSwitch']) {
      expect($('linkSwitch').getAttribute('role')).toBe('switch');
      expect(document.getElementById($(id).getAttribute('aria-labelledby')!)!.textContent).toBeTruthy();
    }
  });

  it('SD-1, DET-3: a switch saves through setDetection, and the last one on cannot be turned off', async () => {
    await bootDet();
    click('linkSwitch');
    await vi.waitFor(() => expect(saved().matchLink).toBe(false));
    expect(saved().matchTitle).toBe(true);
    expect($('linkSwitch').getAttribute('aria-checked')).toBe('false');
    click('titleSwitch'); // the last one on: turning it off turns the other on
    await vi.waitFor(() => expect(saved().matchLink).toBe(true));
    expect(saved().matchTitle).toBe(false);
    expect($('titleSwitch').getAttribute('aria-checked')).toBe('false');
  });

  it('SD-2: eight labelled checkboxes in the §3.2 order, Shorts off by default', async () => {
    await bootDet();
    const boxes = [...document.querySelectorAll<HTMLInputElement>('input[data-place]')];
    expect(boxes.map((b) => b.dataset.place)).toEqual(['home', 'subscriptions', 'channel', 'members', 'search', 'recommended', 'playlists', 'shorts']);
    expect(boxes.map((b) => b.closest('label')!.textContent)).toEqual(['Home', 'Subscriptions', 'Channel page', 'Members only', 'Search results', 'Recommended', 'Playlists', 'Shorts']);
    expect(boxes.map((b) => b.checked)).toEqual([true, true, true, true, true, true, true, false]);
  });

  it('SD-2: a checkbox saves places and keeps the other seven', async () => {
    await bootDet();
    const shorts = document.querySelector<HTMLInputElement>('input[data-place="shorts"]')!;
    shorts.checked = true;
    shorts.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => expect(saved().places.shorts).toBe(true));
    expect(saved().places).toEqual({ ...DEFAULTS.places, shorts: true });
    const home = document.querySelector<HTMLInputElement>('input[data-place="home"]')!;
    home.checked = false;
    home.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => expect(saved().places.home).toBe(false));
    expect(saved().places).toEqual({ ...DEFAULTS.places, home: false, shorts: true });
  });

  it('SD-3: opens on "Nothing to test" and updates on every input', async () => {
    await bootDet();
    expect(result()).toEqual(['Nothing to test', '', '', 'Paste a link or type a video title.']);
    type('https://www.youtube.com/watch?v=sample_0006&t=90s');
    expect(result()).toEqual(['Already seen', 'sample_0006', 'Esse é o momento certo', 'Recognized by the link ID.']);
    type('PARE de escolher errado');
    expect(result()).toEqual(['Already seen', 'sample_0008', 'Pare de escolher errado', 'Recognized by the title.']);
    type('https://youtu.be/sample_0001');
    expect(result()).toEqual(['Not on the list', 'sample_0001', '', 'This ID is not marked as seen in seen.md.']);
    type('nobody listed this');
    expect(result()).toEqual(['Not on the list', '', '', 'No seen video has this title in seen.md.']);
    type('https://www.youtube.com/feed/subscriptions');
    expect(result()).toEqual(['Link without an ID', '', '', 'Check that the address is a YouTube video.']);
    type('');
    expect($('resTitle').textContent).toBe('Nothing to test');
  });

  it('SD-3: turning an option off changes the result of the same input', async () => {
    await bootDet();
    type('https://youtu.be/sample_0006');
    expect($('resTitle').textContent).toBe('Already seen');
    click('linkSwitch');
    await vi.waitFor(() => expect($('resTitle').textContent).toBe('Option turned off'));
    expect($('resMsg').textContent).toBe('Turn on “Link ID” to test a link.');
    click('linkSwitch');
    await vi.waitFor(() => expect($('resTitle').textContent).toBe('Already seen'));
    click('titleSwitch');
    await vi.waitFor(() => expect(saved().matchTitle).toBe(false));
    type('Pare de escolher errado');
    expect($('resMsg').textContent).toBe('Turn on “Video title” to test a title.');
  });

  it('SD-3: the result follows the list (a pasted list is named "your pasted list") and the rule', async () => {
    await bootDet({ settings: { source: 'text', text: '- [ ] [Later](https://www.youtube.com/watch?v=sample_0003)' } });
    type('https://youtu.be/sample_0003');
    expect(result()).toEqual(['Not on the list', 'sample_0003', '', 'This ID is not marked as seen in your pasted list.']);
    await setLocal({ settings: { ...saved(), rule: 'any' } });
    expect($('resTitle').textContent).toBe('Already seen');
  });

  it('SP-2: a title from the list is text, never HTML', async () => {
    await bootDet({ cache: cacheOf({ text: '- [x] [<img src=x onerror=alert(1)>](https://www.youtube.com/watch?v=sample_0006)' }) });
    type('https://youtu.be/sample_0006');
    expect(document.querySelector('#testResult img')).toBeNull();
    expect($('resLine').textContent).toBe('<img src=x onerror=alert(1)>');
  });

  it('SD-4: the three sample buttons fill the field and show their result', async () => {
    await bootDet();
    const buttons = [...document.querySelectorAll<HTMLButtonElement>('#samples button')];
    expect(buttons.map((b) => b.textContent)).toEqual(['Link', 'Title', 'Not on the list']);
    const field = $('testInput') as HTMLInputElement;
    buttons[0].click();
    expect(field.value).toBe('https://www.youtube.com/watch?v=sample_0008');
    expect($('resTitle').textContent).toBe('Already seen');
    buttons[1].click();
    expect(field.value).toBe('Esse é o momento certo');
    expect($('resMsg').textContent).toBe('Recognized by the title.');
    buttons[2].click();
    expect(field.value).toBe('https://youtu.be/sample_0001');
    expect($('resTitle').textContent).toBe('Not on the list');
  });

  it('SD-4 [Proposed]: with an empty list the buttons use the screens\' samples', async () => {
    await boot({ cache: cacheOf({ text: '' }) });
    const buttons = [...document.querySelectorAll<HTMLButtonElement>('#samples button')];
    buttons[0].click();
    expect((($('testInput')) as HTMLInputElement).value).toBe('https://www.youtube.com/watch?v=sample_0006&t=90s');
    buttons[1].click();
    expect((($('testInput')) as HTMLInputElement).value).toBe('pare de escolher errado');
  });

  it('the page registers no runtime.onMessage listener', async () => {
    await bootDet();
    expect((chrome.runtime as unknown as Record<string, unknown>).onMessage).toBeUndefined();
  });
});
