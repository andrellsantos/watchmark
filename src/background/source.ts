import type { Cache } from '../core/types';
import { loadState } from '../shared/storage';
import { ensureOffscreen } from './offscreen';

// Every tab's hello asks for a reread: share the one in flight, so N tabs make one read and one cache write.
let pending: Promise<Cache> | null = null;

/** Reads the list from its source into `cache`. On a failed read the old text stays, so marks keep working (FA-4, PO-7). */
export function reread(): Promise<Cache> {
  pending ??= doReread().finally(() => { pending = null; });
  return pending;
}

async function doReread(): Promise<Cache> {
  const { settings, cache } = await loadState();
  if (settings.source !== 'file') return cache; // text: nothing to read. url: Task 16.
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
