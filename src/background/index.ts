import { defaultLanguage } from '../core/i18n';
import { DEFAULTS } from '../core/settings';
import type { Settings } from '../core/types';
import type { MarkResult, Msg } from '../shared/messages';
import { loadState, saveSettings } from '../shared/storage';
import { onCount, onTabRemoved, refreshBadges } from './badge';
import { handleMark, handleUndo, type MarkDeps } from './mark';
import { ensureOffscreen } from './offscreen';
import { flushPending } from './pending';
import { serial } from './queue';
import { reread } from './source';

const ALARM = 'reread';

// WR-6, D-08: marks, undos and rereads all run in this one queue. A reread reads the cache, awaits the file and writes the cache back,
// so a mark that landed in between would be lost. Requests that arrive while a reread is WAITING share it (D-29).
const queue = serial();
// WR-10: after a reread that gave `ok`, the pending marks go into the file, in the same queue job. The answer is the cache after the flush.
async function rereadAndFlush(fresh: boolean) {
  const read = await reread(fresh);
  if (read.state !== 'ok') return read;
  try {
    await flushPending(deps);
  } catch (e) {
    console.warn('Watchmark: writing the pending marks failed', e); // they stay in `pending` for the next reread
  }
  return (await loadState()).cache;
}
// D-29: never share a reread that already runs: its answer can be older than the request (Allow access during a hello's reread
// would get `expired` and no flush). A fresh request makes the waiting job fresh (FA-9).
let waiting: { fresh: boolean; job: ReturnType<typeof rereadAndFlush> } | null = null;
function queuedReread(fresh = false) {
  if (waiting) { waiting.fresh ||= fresh; return waiting.job; }
  const w = { fresh, job: undefined as unknown as ReturnType<typeof rereadAndFlush> };
  w.job = queue(() => { waiting = null; return rereadAndFlush(w.fresh); });
  waiting = w;
  return w.job;
}

const deps: MarkDeps = {
  load: loadState,
  editFile: async (action) => {
    await ensureOffscreen();
    return chrome.runtime.sendMessage({ target: 'offscreen', type: 'edit', action });
  },
  saveSettings,
  saveOverrides: (overrides) => chrome.storage.local.set({ overrides }),
  saveCache: (cache) => chrome.storage.local.set({ cache }),
  savePending: (pending) => chrome.storage.local.set({ pending }),
};
const failed = (e: unknown): MarkResult => { console.warn('Watchmark: mark failed', e); return { ok: false, message: 'errUnreachable', vars: {} }; };

// D-31: install takes Chrome's language. The update from 0.1.0 (stored settings with no language) also reads its stored
// default "Seen" as the language's default, so the badge follows the language (LG-6). schemaVersion stays 1.
chrome.runtime.onInstalled.addListener(async () => {
  const { settings } = await chrome.storage.local.get<{ settings?: Partial<Settings> }>('settings');
  const language = defaultLanguage(chrome.i18n.getUILanguage());
  if (!settings) await chrome.storage.local.set({ settings: { ...DEFAULTS, language } });
  else if (!settings.language) await chrome.storage.local.set({ settings: { ...settings, language, ...(settings.badgeText === 'Seen' && { badgeText: null }) } });
});

chrome.runtime.onMessage.addListener((msg: Msg & { target?: string }, sender, reply) => {
  if (msg?.target) return; // addressed to the offscreen document
  if (msg?.type === 'count') {
    // D-06: the tab comes from the sender, so no `tabs` permission is needed.
    const tabId = sender.tab?.id;
    if (tabId !== undefined) loadState().then((s) => onCount(tabId, msg.seen, msg.total, s.settings.enabled)).catch((e) => console.warn('Watchmark: count failed', e));
    return;
  }
  if (msg?.type === 'hello') {
    // SF-5: reread when a YouTube tab opens, then every 5 minutes while one is open.
    (async () => {
      if (!(await loadState()).settings.autoReload) return;
      await queuedReread();
      if (!(await chrome.alarms.get(ALARM))) await chrome.alarms.create(ALARM, { periodInMinutes: 5 });
    })().then(() => reply({}), (e) => { console.warn('Watchmark: hello failed', e); reply({}); });
    return true;
  }
  if (msg?.type === 'reread') {
    queuedReread(msg.fresh === true).then(reply, (e) => { console.warn('Watchmark: reread failed', e); reply(null); });
    return true;
  }
  if (msg?.type === 'mark') {
    queue(() => handleMark(msg, deps)).then(reply, (e) => reply(failed(e)));
    return true;
  }
  if (msg?.type === 'undo') {
    queue(() => handleUndo(msg.undo, deps)).then(reply, (e) => reply(failed(e)));
    return true;
  }
});

chrome.tabs.onRemoved.addListener((tabId) => { onTabRemoved(tabId).catch((e) => console.warn('Watchmark: dropping the count failed', e)); });

// PO-9: no badge while marking is off.
chrome.storage.onChanged.addListener((changes, area) => {
  const c = changes.settings as { oldValue?: Settings; newValue?: Settings } | undefined;
  if (area === 'local' && c && c.oldValue?.enabled !== c.newValue?.enabled) {
    loadState().then((s) => refreshBadges(s.settings.enabled)).catch((e) => console.warn('Watchmark: refreshing the badges failed', e));
  }
});

chrome.alarms.onAlarm.addListener(async (a) => {
  if (a.name !== ALARM) return;
  const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
  if (!tabs.length || !(await loadState()).settings.autoReload) await chrome.alarms.clear(ALARM);
  else await queuedReread();
});
