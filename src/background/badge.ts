// PO-9, D-06: the toolbar badge per tab, and the per-tab counts the popup reads from storage.session.
import type { Counts } from '../shared/messages';
import { serial } from './queue';

// Counts are one object under one key: several tabs reporting at once must not overwrite each other.
const queue = serial();
const getCounts = async (): Promise<Counts> => (await chrome.storage.session.get<{ counts?: Counts }>('counts')).counts ?? {};
const setText = (tabId: number, seen: number, enabled: boolean) =>
  chrome.action.setBadgeText({ tabId, text: enabled && seen > 0 ? String(seen) : '' });

export const onCount = (tabId: number, seen: number, total: number, enabled: boolean): Promise<void> =>
  queue(async () => {
    const counts = await getCounts();
    counts[tabId] = { seen, total };
    await chrome.storage.session.set({ counts });
    await setText(tabId, seen, enabled);
    await chrome.action.setBadgeBackgroundColor({ tabId, color: '#C8F04A' });
    await chrome.action.setBadgeTextColor({ tabId, color: '#15180E' });
  });

export const onTabRemoved = (tabId: number): Promise<void> =>
  queue(async () => {
    const counts = await getCounts();
    delete counts[tabId];
    await chrome.storage.session.set({ counts });
  });

/** Marking turned on or off: show or clear the badge of every tab we know. A closed tab is skipped. */
export const refreshBadges = (enabled: boolean): Promise<void> =>
  queue(async () => {
    const counts = await getCounts();
    await Promise.allSettled(Object.entries(counts).map(([id, c]) => setText(Number(id), c.seen, enabled)));
  });
