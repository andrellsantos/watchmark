import { buildIndex, seenCount } from '../core/match';
import { parseList } from '../core/parse';
import type { Counts } from '../shared/messages';
import { loadHandle } from '../shared/handle';
import { readAgo, t } from '../core/i18n';
import { applyLanguage } from '../shared/i18n';
import { listText, loadState, onState, saveSettings, type State } from '../shared/storage';
import { countText, expiredBody, fileNote, pendingNote, popupView, videoCount } from './view';

// No chrome.runtime.onMessage here: the worker's { target: 'offscreen' } messages reach every extension page. State arrives through storage.onChanged.
let state: State;
// requestPermission is not in TypeScript's DOM lib yet.
type Handle = FileSystemFileHandle & { requestPermission(d: { mode: 'read' | 'readwrite' }): Promise<PermissionState> };
let handle: Handle | null = null; // loaded at open, so Allow access can call requestPermission inside its click (FA-5, spike check 5)
let tab: { id?: number; onYouTube: boolean } = { onYouTube: false };
let counts: Counts = {};

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const openOptions = (suffix: string) => chrome.tabs.create({ url: chrome.runtime.getURL(`src/options/options.html${suffix}`) });

function render() {
  const { settings, cache, overrides, pending } = state;
  const now = Date.now();
  const lang = settings.language;
  applyLanguage(document, lang); // LG-3: at open and on every change; cheap, and the computed text below is set after it
  const view = popupView({ settings, cache, hasHandle: handle !== null, onYouTube: tab.onYouTube });
  document.body.dataset.view = view;
  for (const e of document.querySelectorAll<HTMLElement>('[data-views]')) e.hidden = !e.dataset.views!.split(' ').includes(view);

  const sw = $('switch');
  sw.setAttribute('aria-checked', String(settings.enabled));
  const c = countText(lang, view, tab.id === undefined ? undefined : counts[tab.id]);
  $('big').hidden = !c;
  $('big').textContent = c?.big ?? '';
  $('rest').textContent = c ? c.rest : t(lang, view === 'off' ? 'popupOff' : 'popupNotYouTube');
  document.querySelectorAll<HTMLInputElement>('input[name="mode"]').forEach((r) => { r.checked = r.value === settings.mode; });

  const seen = seenCount(buildIndex(parseList(listText(settings, cache)), settings.rule, settings.section, overrides));
  const name = settings.source === 'text' ? t(lang, 'pastedTextName') : cache.name;
  const note = fileNote(cache.state);
  $('fileName').textContent = name;
  $('fileMeta').textContent = note ? t(lang, note, { file: name })
    : settings.source === 'text' || !cache.readAt ? videoCount(lang, seen) : t(lang, 'popupFileMeta', { count: videoCount(lang, seen), ago: readAgo(lang, cache.readAt, now) });

  // The file name is set in mono, so the sentence is built around it. U+2063 marks where it goes.
  const [before, after = ''] = expiredBody(lang, '\u2063', cache.readAt, now, seen).split('\u2063');
  const code = document.createElement('code');
  code.textContent = name;
  $('expiredBody').replaceChildren(before, code, after);

  const waiting = pendingNote(lang, settings, pending.length, name); // PO-10
  for (const id of ['filePending', 'expiredPending']) { $(id).hidden = waiting === null; $(id).textContent = waiting ?? ''; }
}

// FA-5: requestPermission must run inside the click. Nothing before it is awaited.
async function allow() {
  let granted = false;
  try {
    granted = handle !== null && (await handle.requestPermission({ mode: state.settings.writeOnMark ? 'readwrite' : 'read' })) === 'granted';
  } catch (e) {
    console.warn('Watchmark: requestPermission failed', e);
  }
  if (granted) await chrome.runtime.sendMessage({ type: 'reread' }); // the new cache arrives through onState
  else await openOptions('?allow=1#file');
}

async function init() {
  const [s, h, tabs, session] = await Promise.all([
    loadState(),
    loadHandle().catch(() => null),
    chrome.tabs.query({ active: true, currentWindow: true }),
    chrome.storage.session.get<{ counts?: Counts }>('counts'),
  ]);
  state = s;
  handle = h as Handle | null;
  counts = session.counts ?? {};
  tab = { id: tabs[0]?.id, onYouTube: !!tabs[0]?.url?.startsWith('https://www.youtube.com/') };

  onState((next) => { state = next; render(); });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'session' && changes.counts) { counts = (changes.counts.newValue as Counts | undefined) ?? {}; render(); } // PO-1
  });

  $('switch').addEventListener('click', () => void saveSettings({ enabled: !state.settings.enabled })); // PO-2
  document.querySelectorAll<HTMLInputElement>('input[name="mode"]').forEach((r) =>
    r.addEventListener('change', () => void saveSettings({ mode: r.value as State['settings']['mode'] }))); // PO-3
  $('reread').addEventListener('click', () => void chrome.runtime.sendMessage({ type: 'reread' })); // PO-4
  $('openSettings').addEventListener('click', () => void chrome.runtime.openOptionsPage());
  document.querySelectorAll<HTMLElement>('[data-open]').forEach((b) => b.addEventListener('click', () => void openOptions(b.dataset.open!))); // PO-6, PO-7
  $('allow').addEventListener('click', () => void allow());
  render();
}

void init();
