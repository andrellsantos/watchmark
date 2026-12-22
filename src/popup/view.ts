// Popup decisions (PO-1 to PO-10) as pure functions of the state, so they can be tested without a browser.
import type { Cache, FileState, Settings } from '../core/types';
import { t } from '../shared/i18n';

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
export function countText(view: PopupViewName, count = { seen: 0, total: 0 }): { big: string; rest: string } | null {
  return view === 'connected' ? { big: String(count.seen), rest: t('popupCount', count.total) } : null;
}

/** PO-4: "read 2 min ago". */
export function readAgo(readAt: number, now: number): string {
  const s = Math.max(0, now - readAt) / 1000;
  if (s < 60) return t('readJustNow');
  const min = Math.floor(s / 60);
  if (min < 60) return t('readMinAgo', min);
  const h = Math.floor(min / 60);
  return h < 24 ? t('readHoursAgo', h) : t('readDaysAgo', Math.floor(h / 24));
}

const two = (n: number) => String(n).padStart(2, '0');

/** PO-7: "yesterday at 21:14", in local time. Older than yesterday: the date. */
export function readWhen(readAt: number, now: number): string {
  const d = new Date(readAt);
  const time = `${two(d.getHours())}:${two(d.getMinutes())}`;
  const day = (x: Date) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
  const today = new Date(now);
  const yesterday = new Date(now);
  yesterday.setDate(today.getDate() - 1);
  if (day(d) === day(today)) return t('whenToday', time);
  if (day(d) === day(yesterday)) return t('whenYesterday', time);
  return t('whenDate', `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, time);
}

/** PO-7, FA-9: the expired sentence. `readAt` 0 means nothing was read from this file, so there is no last read to name. `file` is the stand-in for the name. */
export const expiredBody = (file: string, readAt: number, now: number, seen: number): string =>
  readAt ? t('expiredBody', file, readWhen(readAt, now), videoCount(seen)) : t('expiredBodyNoRead', file);

export const videoCount = (n: number): string => (n === 1 ? t('videoCountOne') : t('videoCountMany', n));

/** The file row shows a missing or locked file in place of the read time. Other states keep the last read (FA-4). */
export function fileNote(state: FileState): 'errMissing' | 'errLocked' | null {
  return state === 'missing' ? 'errMissing' : state === 'locked' ? 'errLocked' : null;
}

/** PO-10: "3 marks waiting to be written to seen.md". Only for a file source with writing on and something pending. No name yet: "your list". */
export function pendingNote(s: Pick<Settings, 'source' | 'writeOnMark'>, n: number, name: string): string | null {
  if (s.source !== 'file' || !s.writeOnMark || n < 1) return null;
  if (n === 1) return name ? t('popupPendingOne', name) : t('popupPendingOneNoName');
  return name ? t('popupPendingMany', n, name) : t('popupPendingManyNoName', n);
}
