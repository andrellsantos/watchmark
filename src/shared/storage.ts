import type { Cache, PendingMark, Settings } from '../core/types';
import { withDefaults } from '../core/settings';

export interface State { settings: Settings; cache: Cache; overrides: Record<string, boolean>; pending: PendingMark[] }

export const EMPTY_CACHE: Cache = Object.freeze({ text: '', name: '', readAt: 0, state: 'none' });

const KEYS: (keyof State)[] = ['settings', 'cache', 'overrides', 'pending'];

export async function loadState(): Promise<State> {
  const r = await chrome.storage.local.get<Partial<State>>(KEYS);
  return { settings: withDefaults(r.settings), cache: r.cache ?? EMPTY_CACHE, overrides: r.overrides ?? {}, pending: r.pending ?? [] };
}

// Saves are read-modify-write, so two at once in one context would lose a key. They run one after another.
let last: Promise<unknown> = Promise.resolve();

/** Merges `patch` into the stored settings. A nested `places` patch must be complete. */
export function saveSettings(patch: Partial<Settings>): Promise<void> {
  const run = last.then(async () => {
    const { settings } = await loadState();
    await chrome.storage.local.set({ settings: withDefaults({ ...settings, ...patch }) });
  });
  last = run.catch(() => {}); // a failed save must not block the next one
  return run;
}

/** PG-5, D-04: calls back with the fresh state whenever settings, cache, overrides or pending marks change. Returns the unsubscribe. */
export function onState(cb: (s: State) => void): () => void {
  const l = (changes: Record<string, unknown>, area: string) => {
    if (area === 'local' && KEYS.some((k) => k in changes)) void loadState().then(cb).catch(() => {}); // an extension reload between the event and the read is not an error (SP-5)
  };
  chrome.storage.onChanged.addListener(l);
  return () => chrome.storage.onChanged.removeListener(l);
}

/** The text to parse: the pasted text for source `text`, else the last read of the file or URL. */
export const listText = (s: Settings, c: Cache): string => (s.source === 'text' ? s.text : c.text);
