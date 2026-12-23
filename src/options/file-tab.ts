// The MD file tab (§7.1): source, file picker and permission, rule, sync, count, content and line table.
import { buildIndex, seenCount } from '../core/match';
import { formatNumber, newFile, t, type Key } from '../core/i18n';
import { parseList } from '../core/parse';
import type { Rule, Source } from '../core/types';
import { toRawUrl } from '../core/url';
import { fileState } from '../shared/file-errors';
import { loadHandle, storeHandle } from '../shared/handle';
import { listText, saveSettings, type State } from '../shared/storage';
import { mountRows } from './rows';
import { cleanSection, fileStatusKey, fileTabView } from './view';

// requestPermission and the pickers are not in TypeScript's DOM lib yet.
type Handle = FileSystemFileHandle & { requestPermission(d: { mode: 'read' | 'readwrite' }): Promise<PermissionState> };
type Pickers = {
  showOpenFilePicker?(o: unknown): Promise<Handle[]>;
  showSaveFilePicker?(o: unknown): Promise<Handle>;
};
const pickers = () => globalThis as unknown as Pickers;
const TYPES = [{ accept: { 'text/markdown': ['.md', '.markdown'], 'text/plain': ['.txt'] } }];
const DEBOUNCE_MS = 300;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const radios = (name: string) => [...document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)];

/** Wires the tab and returns its render function. No chrome.runtime.onMessage here: the worker's { target: 'offscreen' } messages reach every extension page. */
export function initFileTab(params: URLSearchParams, first: State): (s: State) => void {
  let state = first;
  // Loaded at open and kept for the page's life: Allow access must call requestPermission inside its click (FA-5, spike check 5),
  // and a live handle may keep Chrome's grant alive (spike check 7). The page draws first; Allow access waits for the handle.
  let handle: Handle | null = null;
  let handleLoaded = false;
  let allowParam = params.get('allow') === '1';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const hasPicker = typeof pickers().showOpenFilePicker === 'function';
  const content = $<HTMLTextAreaElement>('content');
  const drawRows = mountRows($('rows'));

  const say = (key: Key | null, name = '') => {
    $('fileMessage').textContent = key ? t(state.settings.language, key, { file: name }) : '';
    $('fileMessage').hidden = !key;
  };

  function render(next: State) {
    state = next;
    const { settings, cache, overrides } = next;
    const v = fileTabView(settings, cache, hasPicker);

    for (const r of radios('source')) {
      r.checked = r.value === settings.source;
      r.closest('label')!.hidden = !v.sources.includes(r.value as Source);
    }
    for (const p of document.querySelectorAll<HTMLElement>('[data-panel]')) p.hidden = p.dataset.panel !== settings.source;

    const lang = settings.language;
    const key = fileStatusKey(cache.state);
    $('fileName').textContent = cache.name || t(lang, 'fileNone');
    $('fileStatus').textContent = key ? t(lang, key, { file: cache.name }) : '';
    $('allow').hidden = !handleLoaded || !(v.showAllow || (allowParam && handle !== null));
    $('changeFile').hidden = !hasPicker;
    $('createFile').hidden = !hasPicker || params.get('create') !== '1';
    if (document.activeElement !== $('url')) $<HTMLInputElement>('url').value = settings.url;
    $('urlStatus').textContent = settings.source === 'url' && cache.state === 'error' ? t(lang, 'errRead', { file: settings.url }) : '';

    for (const r of radios('rule')) r.checked = r.value === settings.rule;
    $('sectionField').hidden = !v.showSection;
    if (document.activeElement !== $('section')) $<HTMLInputElement>('section').value = settings.section;
    $('autoSwitch').setAttribute('aria-checked', String(settings.autoReload));
    $('writeSwitch').setAttribute('aria-checked', String(settings.writeOnMark));
    $<HTMLButtonElement>('writeSwitch').disabled = v.writeDisabled; // SF-6

    const text = listText(settings, cache);
    content.readOnly = !v.contentEditable; // SF-8
    if (timer === undefined && content.value !== text) content.value = text; // never overwrite what the user typed and has not saved yet

    const lines = parseList(text);
    const n = seenCount(buildIndex(lines, settings.rule, settings.section, overrides));
    $('big').textContent = formatNumber(lang, n); // SF-7, LG-7
    $('bigText').textContent = t(lang, n === 1 ? 'listCountOne' : 'listCountMany');
    drawRows(lines, settings.rule, settings.section, lang);
  }

  // FA-7: a cancelled picker is silent; anything else says what happened.
  // A picker failure has no file to name, so it gets the name-free errPicker. Allow access names the file it has.
  function fail(e: unknown, picker = false) {
    if ((e as { name?: string } | null)?.name === 'AbortError') return;
    console.warn('Watchmark: choosing the file failed', e);
    const st = fileState(e);
    if (picker || st === 'error') return say('errPicker');
    say(st === 'missing' ? 'errMissing' : st === 'locked' ? 'errLocked' : 'expiredTitle', state.cache.name);
  }

  async function adopt(h: Handle) {
    handle = h;
    await storeHandle(h);
    await saveSettings({ source: 'file' });
    await chrome.runtime.sendMessage({ type: 'reread', fresh: true }); // FA-9: a failed read must not keep the old file's list. The new cache arrives through onState
  }

  // Spike check 7: requestPermission works in the same click, right after the picker, so one click suffices.
  async function changeFile() {
    say(null);
    try {
      const [h] = await pickers().showOpenFilePicker!({ types: TYPES });
      const asked = h.requestPermission({ mode: state.settings.writeOnMark ? 'readwrite' : 'read' }); // before any other await, IndexedDB included
      await asked.catch(() => null); // a refusal is not fatal: the file is kept and the reread reports the state
      await adopt(h);
    } catch (e) { fail(e, true); }
  }

  // PO-6: the save picker already grants readwrite.
  async function createFile() {
    say(null);
    try {
      const file = newFile(state.settings.language); // LG-9
      const h = await pickers().showSaveFilePicker!({ suggestedName: file.name, types: TYPES });
      const w = await h.createWritable();
      await w.write(file.text);
      await w.close();
      await adopt(h);
    } catch (e) { fail(e, true); }
  }

  // FA-5: requestPermission runs inside the click with nothing awaited before it. A refusal never loops.
  async function allow() {
    say(null);
    if (!handle) return say('errPicker');
    try {
      const asked = handle.requestPermission({ mode: state.settings.writeOnMark ? 'readwrite' : 'read' });
      if ((await asked) !== 'granted') return say('expiredTitle');
      allowParam = false;
      await chrome.runtime.sendMessage({ type: 'reread' });
    } catch (e) { fail(e); }
  }

  // SF-2: the permission is asked for that one origin, as the first await of the click (a keypress counts too). Denied or invalid changes nothing.
  async function useUrl() {
    const say = (key: Key | null, site = '') => {
      $('urlMessage').textContent = key ? t(state.settings.language, key, { site }) : '';
      $('urlMessage').hidden = !key;
    };
    say(null);
    const raw = toRawUrl($<HTMLInputElement>('url').value);
    if (!raw) return say('errUrlInvalid');
    const { origin, host } = new URL(raw);
    try {
      if (!(await chrome.permissions.request({ origins: [origin + '/*'] }))) return say('errUrlDenied', host);
      await saveSettings({ source: 'url', url: raw });
      await chrome.runtime.sendMessage({ type: 'reread', fresh: true }); // FA-9
    } catch (e) {
      console.warn('Watchmark: asking for the address failed', e);
      say('errUrlDenied', host);
    }
  }

  const pending = (patch: Parameters<typeof saveSettings>[0]) => void saveSettings(patch);
  // SF-10: only `source` is saved. FA-9: then a fresh reread, so the cache stops describing the other source's list.
  radios('source').forEach((r) => r.addEventListener('change', () => void saveSettings({ source: r.value as Source })
    .then(() => chrome.runtime.sendMessage({ type: 'reread', fresh: true })).catch((e) => console.warn('Watchmark: switching the source failed', e))));
  radios('rule').forEach((r) => r.addEventListener('change', () => pending({ rule: r.value as Rule })));
  $('section').addEventListener('input', (e) => pending({ section: cleanSection((e.target as HTMLInputElement).value) }));
  $('autoSwitch').addEventListener('click', () => pending({ autoReload: !state.settings.autoReload }));
  $('writeSwitch').addEventListener('click', () => pending({ writeOnMark: !state.settings.writeOnMark }));
  const flush = () => { clearTimeout(timer); timer = undefined; pending({ text: content.value }); };
  content.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(flush, DEBOUNCE_MS); }); // SF-3
  content.addEventListener('blur', () => { if (timer !== undefined) flush(); });
  $('changeFile').addEventListener('click', () => void changeFile());
  $('createFile').addEventListener('click', () => void createFile());
  $('allow').addEventListener('click', () => void allow());
  $('useUrl').addEventListener('click', () => void useUrl());
  $('url').addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter') void useUrl(); });

  render(first);
  void loadHandle().catch(() => null).then((h) => {
    handle ??= h as Handle | null; // a file chosen meanwhile wins
    handleLoaded = true;
    render(state);
  });
  return render;
}
