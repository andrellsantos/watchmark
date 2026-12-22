import type { Cache } from '../core/types';
import { toRawUrl } from '../core/url';
import { loadState } from '../shared/storage';
import { ensureOffscreen } from './offscreen';

/**
 * Reads the list from its source into `cache`. On a failed read the old text stays, so marks keep working (FA-4, PO-7).
 * `fresh` (FA-9): the file or the source just changed, so the old list is not this list. A failed read then leaves an empty list
 * with the new name, `readAt` 0 and the state. The worker shares waiting rereads in one queue job (D-29), so none is shared here.
 */
export function reread(fresh = false): Promise<Cache> {
  return doReread(fresh);
}

const BLANK: Cache = { text: '', name: '', readAt: 0, state: 'none' };

// The last path segment, decoded; the host when the path is `/`.
function urlName(raw: string): string {
  const u = new URL(raw);
  const last = u.pathname.split('/').filter(Boolean).pop() ?? u.hostname;
  try { return decodeURIComponent(last); } catch { return last; }
}

// SP-1: the only network request the extension makes. res.text() decodes UTF-8 and drops a BOM; marks never write to a URL source.
async function readUrl(url: string, cache: Cache): Promise<Cache> {
  try {
    const raw = toRawUrl(url);
    if (!raw) throw new Error('not an https address');
    const res = await fetch(raw, { cache: 'no-store', credentials: 'omit' });
    if (!res.ok) return { ...cache, state: 'error', error: String(res.status) };
    return { text: await res.text(), name: urlName(raw), readAt: Date.now(), state: 'ok' };
  } catch (e) {
    return { ...cache, state: 'error', error: e instanceof Error ? e.message : String(e) };
  }
}

async function doReread(fresh: boolean): Promise<Cache> {
  const st = await loadState();
  const { settings } = st;
  if (settings.source === 'text') return st.cache;
  if (settings.source === 'url' && !settings.url.trim()) { // nothing to read yet (SF-10 saves only the source)
    if (!fresh) return st.cache;
    await chrome.storage.local.set({ cache: BLANK }); // FA-9: not the file's list
    return BLANK;
  }
  if (settings.source === 'url') {
    let name = '';
    try { name = urlName(toRawUrl(settings.url) ?? ''); } catch { /* not an address: no name */ }
    const next = await readUrl(settings.url, fresh ? { ...BLANK, name } : st.cache);
    if (next.state === 'error') console.warn('Watchmark: reading the address failed', next.error);
    await chrome.storage.local.set({ cache: next });
    return next;
  }
  let next: Cache;
  try {
    await ensureOffscreen();
    const r = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'read' });
    if (r && 'text' in r) next = { text: r.text, name: r.name, readAt: Date.now(), state: 'ok' };
    else next = fresh ? { ...BLANK, name: r?.name ?? '', state: r?.state ?? 'error' } : { ...st.cache, state: r?.state ?? 'error' };
  } catch (e) {
    console.warn('Watchmark: reading the file failed', e);
    next = fresh ? { ...BLANK, state: 'error' } : { ...st.cache, state: 'error' };
  }
  await chrome.storage.local.set({ cache: next });
  return next;
}
