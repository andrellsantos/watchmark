import type { Counts } from '../shared/messages';
import { loadHandle } from '../shared/handle';
import { parts, t } from '../core/i18n';
import { applyLanguage } from '../shared/i18n';
import { loadState, onState, saveSettings, type State } from '../shared/storage';
import { expiredBody, pendingNote, popupView } from './view';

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
  const { settings, cache, pending } = state;
  const now = Date.now();
  const lang = settings.language;
  applyLanguage(document, lang); // LG-3: at open and on every change; cheap, and the computed text below is set after it
  const view = popupView({ settings, cache, hasHandle: handle !== null, onYouTube: tab.onYouTube });
  document.body.dataset.view = view;
  for (const e of document.querySelectorAll<HTMLElement>('[data-views]')) e.hidden = !e.dataset.views!.split(' ').includes(view);

  $('switch').setAttribute('aria-checked', String(settings.enabled));

  // PO-11, PO-12, PO-8: the count line. The two numbers are set apart in <strong>; every piece goes in through textContent (SP-2).
  const count = tab.id === undefined ? undefined : counts[tab.id];
  $('count').replaceChildren(...(view === 'connected'
    ? parts(lang, 'popupCount', { seen: count?.seen ?? 0, total: count?.total ?? 0 }).map((p) => {
      if (typeof p === 'string') return p;
      const n = document.createElement('strong');
      n.textContent = p.value;
      return n;
    })
    : [t(lang, view === 'off' ? 'popupOff' : 'popupNotYouTube')]));

  const name = cache.name;
  $('expiredBody').textContent = expiredBody(lang, name, cache.readAt, now);
  const waiting = view === 'expired' ? pendingNote(lang, settings, pending.length, name) : null; // PO-10, PO-15: this view only
  $('expiredPending').hidden = waiting === null;
  $('expiredPending').textContent = waiting ?? '';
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
  $('openSettings').addEventListener('click', () => void chrome.runtime.openOptionsPage());
  document.querySelectorAll<HTMLElement>('[data-open]').forEach((b) => b.addEventListener('click', () => void openOptions(b.dataset.open!))); // PO-13, PO-7
  $('allow').addEventListener('click', () => void allow());
  render();
}

void init();
