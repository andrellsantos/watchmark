import { DEFAULTS } from '../core/settings';
import { loadState } from '../shared/storage';
import { reread } from './source';

const ALARM = 'reread';

chrome.runtime.onInstalled.addListener(async () => {
  const { settings } = await chrome.storage.local.get('settings');
  if (!settings) await chrome.storage.local.set({ settings: DEFAULTS }); // schema v1
});

chrome.runtime.onMessage.addListener((msg: { target?: string; type?: string }, _sender, reply) => {
  if (msg?.target) return; // addressed to the offscreen document
  if (msg?.type === 'hello') {
    // SF-5: reread when a YouTube tab opens, then every 5 minutes while one is open.
    (async () => {
      if (!(await loadState()).settings.autoReload) return;
      await reread();
      if (!(await chrome.alarms.get(ALARM))) await chrome.alarms.create(ALARM, { periodInMinutes: 5 });
    })().then(() => reply({}), (e) => { console.warn('Watchmark: hello failed', e); reply({}); });
    return true;
  }
  if (msg?.type === 'reread') {
    reread().then(reply, (e) => { console.warn('Watchmark: reread failed', e); reply(null); });
    return true;
  }
});

chrome.alarms.onAlarm.addListener(async (a) => {
  if (a.name !== ALARM) return;
  const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
  if (!tabs.length || !(await loadState()).settings.autoReload) await chrome.alarms.clear(ALARM);
  else await reread();
});
