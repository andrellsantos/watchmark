// Popup decisions (PO-1 to PO-10) as pure functions of the state, so they can be tested without a browser.
import { formatNumber, readWhen, t, type Language } from '../core/i18n';
import type { Cache, FileState, Settings } from '../core/types';

export type PopupViewName = 'first-use' | 'off' | 'expired' | 'not-youtube' | 'connected';

/** The first matching state wins: first use, then off, then expired, then not on YouTube (PO-5 to PO-8). */
export function popupView(i: { settings: Settings; cache: Cache; hasHandle: boolean; onYouTube: boolean }): PopupViewName {
  const { settings, cache } = i;
  if ((settings.source === 'file' && !i.hasHandle) || (settings.source === 'url' && !settings.url)) return 'first-use';
  if (!settings.enabled) return 'off';
  if (settings.source === 'file' && cache.state === 'expired') return 'expired';
  return i.onYouTube ? 'connected' : 'not-youtube';
}

/** PO-1, PO-5: the big number and its caption, only when connected. Until the page reports, it is 0 of 0. */
export function countText(lang: Language, view: PopupViewName, count = { seen: 0, total: 0 }): { big: string; rest: string } | null {
  return view === 'connected' ? { big: formatNumber(lang, count.seen), rest: t(lang, 'popupCount', { total: count.total }) } : null;
}

/** PO-7, FA-9: the expired sentence. `readAt` 0 means nothing was read from this file, so there is no last read to name. `file` is the stand-in for the name. */
export const expiredBody = (lang: Language, file: string, readAt: number, now: number, seen: number): string =>
  readAt ? t(lang, 'expiredBody', { file, when: readWhen(lang, readAt, now), count: videoCount(lang, seen) }) : t(lang, 'expiredBodyNoRead', { file });

export const videoCount = (lang: Language, n: number): string => (n === 1 ? t(lang, 'videoCountOne') : t(lang, 'videoCountMany', { n }));

/** The file row shows a missing or locked file in place of the read time. Other states keep the last read (FA-4). */
export function fileNote(state: FileState): 'errMissing' | 'errLocked' | null {
  return state === 'missing' ? 'errMissing' : state === 'locked' ? 'errLocked' : null;
}

/** PO-10: "3 marks waiting to be written to seen.md". Only for a file source with writing on and something pending. No name yet: "your list". */
export function pendingNote(lang: Language, s: Pick<Settings, 'source' | 'writeOnMark'>, n: number, name: string): string | null {
  if (s.source !== 'file' || !s.writeOnMark || n < 1) return null;
  if (n === 1) return name ? t(lang, 'popupPendingOne', { file: name }) : t(lang, 'popupPendingOneNoName');
  return name ? t(lang, 'popupPendingMany', { n, file: name }) : t(lang, 'popupPendingManyNoName', { n });
}
