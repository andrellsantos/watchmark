import type { Cache } from '../core/types';
import { loadState } from '../shared/storage';
import { ensureOffscreen } from './offscreen';

/** Reads the list from its source into `cache`. On a failed read the old text stays, so marks keep working (FA-4, PO-7). */
export async function reread(): Promise<Cache> {
  const { settings, cache } = await loadState();
  if (settings.source !== 'file') return cache; // text: nothing to read. url: Task 16.
  let next: Cache;
  try {
    await ensureOffscreen();
    const r = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'read' });
    next = r && 'text' in r ? { text: r.text, name: r.name, readAt: Date.now(), state: 'ok' } : { ...cache, state: r?.state ?? 'error' };
  } catch {
    next = { ...cache, state: 'error' };
  }
  await chrome.storage.local.set({ cache: next });
  return next;
}
