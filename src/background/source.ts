import type { Cache } from '../core/types';
import { toRawUrl } from '../core/url';
import { loadState } from '../shared/storage';
import { ensureOffscreen } from './offscreen';

// Every tab's hello asks for a reread: share the one in flight, so N tabs make one read and one cache write.
let pending: Promise<Cache> | null = null;

/** Reads the list from its source into `cache`. On a failed read the old text stays, so marks keep working (FA-4, PO-7). */
export function reread(): Promise<Cache> {
  pending ??= doReread().finally(() => { pending = null; });
  return pending;
}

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

async function doReread(): Promise<Cache> {
  const { settings, cache } = await loadState();
  if (settings.source === 'text' || (settings.source === 'url' && !settings.url.trim())) return cache; // nothing to read (no address yet: SF-10 saves only the source)
  if (settings.source === 'url') {
    const next = await readUrl(settings.url, cache);
    if (next.state === 'error') console.warn('Watchmark: reading the address failed', next.error);
    await chrome.storage.local.set({ cache: next });
    return next;
  }
  let next: Cache;
  try {
    await ensureOffscreen();
    const r = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'read' });
    next = r && 'text' in r ? { text: r.text, name: r.name, readAt: Date.now(), state: 'ok' } : { ...cache, state: r?.state ?? 'error' };
  } catch (e) {
    console.warn('Watchmark: reading the file failed', e);
    next = { ...cache, state: 'error' };
  }
  await chrome.storage.local.set({ cache: next });
  return next;
}
