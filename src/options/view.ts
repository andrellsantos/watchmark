// Settings page decisions (§7). Pure: no Chrome or DOM APIs.
import { readAgo, t, type Key, type Language } from '../core/i18n';
import type { Cache, FileState, Settings, Source } from '../core/types';

export type Tab = 'file' | 'appearance' | 'detection';
const TABS: readonly string[] = ['file', 'appearance', 'detection'];

/** The page is routed by its hash: `#file`, `#appearance`, `#detection`. Anything else is the MD file tab. */
export const tabFromHash = (hash: string): Tab => (TABS.includes(hash.replace(/^#/, '')) ? (hash.replace(/^#/, '') as Tab) : 'file');

/** SF-11: what each source shows. `showFileRow`, `showAddress` and `showTextBox` are the source field of the table; `showAllow` is FA-5. */
export function fileTabView(s: Settings, c: Cache, hasPicker: boolean): {
  sources: Source[]; showFileRow: boolean; showAddress: boolean; showTextBox: boolean; showReadAgain: boolean; showChangeFile: boolean;
  showAutoReload: boolean; showSave: boolean; showSection: boolean; showAllow: boolean;
} {
  const file = s.source === 'file';
  const url = s.source === 'url';
  return {
    sources: (['file', 'url', 'text'] as const).filter((x) => x !== 'file' || hasPicker), // FA-8
    showFileRow: file, showAddress: url, showTextBox: s.source === 'text',
    showReadAgain: file || url, showChangeFile: file, showAutoReload: file || url, showSave: file,
    showSection: s.rule === 'section', // SF-4
    showAllow: c.state === 'expired',
  };
}

/** SF-4: the section name as the heading parser reads it back. Only a closing sequence after a space is dropped (CommonMark): `Seen #` is `Seen`, `C#` stays `C#`. */
export const cleanSection = (s: string): string => s.trim().replace(/\s+#+\s*$/, '').trim();

/** FA-7: the message key for a file state other than `ok`, filled with the file name. `ok` has the time instead (`statusLine`); `none` has no line. */
export function fileStatusKey(state: FileState): Key | null {
  switch (state) {
    case 'none': case 'ok': return null;
    case 'expired': return 'expiredTitle';
    case 'missing': return 'errMissing';
    case 'locked': return 'errLocked';
    default: return 'errRead';
  }
}

/** SF-11, FA-7: the line under the file name. "Connected, read 2 min ago", or the message for the file's state. */
export function statusLine(lang: Language, c: Cache, now: number): string {
  if (c.state === 'ok') return readAgo(lang, c.readAt, now);
  const key = fileStatusKey(c.state);
  return key ? t(lang, key, { file: c.name }) : '';
}

/** §7.2, SA-2: Dim shows the strength and the badge options, Badge only just the badge options, Hide neither but the note under the cards (images 12 to 14). */
export const appearanceView = (s: Settings): { showStrength: boolean; showBadge: boolean; showHideNote: boolean } => ({ showStrength: s.mode === 'dim', showBadge: s.mode !== 'hide', showHideNote: s.mode === 'hide' });
