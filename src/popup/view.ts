// Popup decisions (PO-5 to PO-8, PO-10, PO-15) as pure functions of the state, so they can be tested without a browser.
import { readWhen, t, type Language } from '../core/i18n';
import type { Cache, Settings } from '../core/types';

export type PopupViewName = 'first-use' | 'off' | 'expired' | 'not-youtube' | 'connected';

/** The first matching state wins: first use, then off, then expired, then not on YouTube (PO-7, PO-8, PO-12, PO-13). */
export function popupView(i: { settings: Settings; cache: Cache; hasHandle: boolean; onYouTube: boolean }): PopupViewName {
  const { settings, cache } = i;
  if ((settings.source === 'file' && !i.hasHandle) || (settings.source === 'url' && !settings.url)) return 'first-use';
  if (!settings.enabled) return 'off';
  if (settings.source === 'file' && cache.state === 'expired') return 'expired';
  return i.onYouTube ? 'connected' : 'not-youtube';
}

/** PO-7, FA-9: the expired sentence. `readAt` 0 means nothing was read from this file, so there is no last read to name. */
export const expiredBody = (lang: Language, file: string, readAt: number, now: number): string =>
  readAt ? t(lang, 'expiredBody', { date: readWhen(lang, readAt, now) }) : t(lang, 'expiredBodyNoRead', { file });

/** PO-10, PO-15: the popup shows it only in the Access expired view. "3 marks waiting to be written to seen.md". Only for a file source with writing on and something pending. No name yet: "your list". */
export function pendingNote(lang: Language, s: Pick<Settings, 'source' | 'writeOnMark'>, n: number, name: string): string | null {
  if (s.source !== 'file' || !s.writeOnMark || n < 1) return null;
  if (n === 1) return name ? t(lang, 'popupPendingOne', { file: name }) : t(lang, 'popupPendingOneNoName');
  return name ? t(lang, 'popupPendingMany', { n, file: name }) : t(lang, 'popupPendingManyNoName', { n });
}
