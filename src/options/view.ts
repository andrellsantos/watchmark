// Settings page decisions (§7). Pure: no Chrome or DOM APIs.
import type { Key } from '../core/i18n';
import type { Cache, FileState, Settings, Source } from '../core/types';

export type Tab = 'file' | 'appearance' | 'detection';
const TABS: readonly string[] = ['file', 'appearance', 'detection'];

/** The page is routed by its hash: `#file`, `#appearance`, `#detection`. Anything else is the MD file tab. */
export const tabFromHash = (hash: string): Tab => (TABS.includes(hash.replace(/^#/, '')) ? (hash.replace(/^#/, '') as Tab) : 'file');

export function fileTabView(s: Settings, c: Cache, hasPicker: boolean): {
  sources: Source[]; writeDisabled: boolean; contentEditable: boolean; showSection: boolean; showAllow: boolean;
} {
  return {
    sources: (['file', 'url', 'text'] as const).filter((x) => x !== 'file' || hasPicker), // FA-8
    writeDisabled: s.source === 'url', // SF-6
    contentEditable: s.source === 'text', // SF-8
    showSection: s.rule === 'section', // SF-4
    showAllow: c.state === 'expired',
  };
}

/** SF-4: the section name as the heading parser reads it back. Only a closing sequence after a space is dropped (CommonMark): `Seen #` is `Seen`, `C#` stays `C#`. */
export const cleanSection = (s: string): string => s.trim().replace(/\s+#+\s*$/, '').trim();

/** FA-7: the message key for the file's state, filled with the file name. `none` has no line. */
export function fileStatusKey(state: FileState): Key | null {
  switch (state) {
    case 'none': return null;
    case 'ok': return 'fileConnected';
    case 'expired': return 'expiredTitle';
    case 'missing': return 'errMissing';
    case 'locked': return 'errLocked';
    default: return 'errRead';
  }
}

/** §7.2, SA-2: Dim shows the strength and the badge options, Badge only just the badge options, Hide neither (screen 12). */
export const appearanceView = (s: Settings): { showStrength: boolean; showBadge: boolean } => ({ showStrength: s.mode === 'dim', showBadge: s.mode !== 'hide' });
