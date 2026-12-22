import { DEFAULTS } from '../core/settings';
import type { MarkResult, Msg } from '../shared/messages';
import { loadState, saveSettings } from '../shared/storage';
import { handleMark, handleUndo, type MarkDeps } from './mark';
import { ensureOffscreen } from './offscreen';
import { serial } from './queue';
import { reread } from './source';

const ALARM = 'reread';

// WR-6, D-08: marks, undos and rereads all run in this one queue. A reread reads the cache, awaits the file and writes the cache back,
// so a mark that landed in between would be lost. Tabs that ask while a reread is waiting share it.
const queue = serial();
let rereadJob: ReturnType<typeof reread> | null = null;
const queuedReread = () => (rereadJob ??= queue(reread).finally(() => { rereadJob = null; }));

const deps: MarkDeps = {
  load: loadState,
  editFile: async (action) => {
    await ensureOffscreen();
    return chrome.runtime.sendMessage({ target: 'offscreen', type: 'edit', action });
  },
  saveSettings,
  saveOverrides: (overrides) => chrome.storage.local.set({ overrides }),
  saveCache: (cache) => chrome.storage.local.set({ cache }),
};
const failed = (e: unknown): MarkResult => { console.warn('Watchmark: mark failed', e); return { ok: false, message: 'errGeneric', subs: [] }; };

chrome.runtime.onInstalled.addListener(async () => {
  const { settings } = await chrome.storage.local.get('settings');
  if (!settings) await chrome.storage.local.set({ settings: DEFAULTS }); // schema v1
});

chrome.runtime.onMessage.addListener((msg: Msg & { target?: string }, _sender, reply) => {
  if (msg?.target) return; // addressed to the offscreen document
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
    queuedReread().then(reply, (e) => { console.warn('Watchmark: reread failed', e); reply(null); });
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

chrome.alarms.onAlarm.addListener(async (a) => {
  if (a.name !== ALARM) return;
  const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
  if (!tabs.length || !(await loadState()).settings.autoReload) await chrome.alarms.clear(ALARM);
  else await queuedReread();
});
