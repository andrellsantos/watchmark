// Shared types. Pure: no Chrome or DOM APIs.
import type { Language } from './i18n';

export type Rule = 'checked' | 'any' | 'section';
export type Mode = 'dim' | 'badge' | 'hide';
export type Corner = 'tl' | 'tr' | 'bl' | 'br';
export type Place = 'home' | 'subscriptions' | 'channel' | 'members' | 'search' | 'recommended' | 'playlists' | 'shorts';
export type Source = 'file' | 'url' | 'text';
export type FileState = 'none' | 'ok' | 'expired' | 'missing' | 'locked' | 'unsupported' | 'error';

export interface Settings {
  schemaVersion: 1;
  enabled: boolean;                               // true
  source: 'file' | 'url' | 'text';                // 'file'
  url: string;                                    // ''
  text: string;                                   // ''
  rule: 'checked' | 'any' | 'section';            // 'checked'
  section: string;                                // ''
  autoReload: boolean;                            // true
  writeOnMark: boolean;                           // true
  mode: 'dim' | 'badge' | 'hide';                 // 'dim'
  dimStrength: number;                            // 62
  badgeText: string | null;                       // null: the language's default text (SA-8, LG-6)
  badgeColor: string;                             // '#C8F04A'
  badgeCorner: 'tl' | 'tr' | 'bl' | 'br';         // 'tl'
  matchLink: boolean;                             // true
  matchTitle: boolean;                            // true
  language: Language;                             // 'en-US'; on install, Chrome's language (LG-2, D-31)
  places: {
    home: boolean; subscriptions: boolean; channel: boolean; members: boolean;
    search: boolean; recommended: boolean; playlists: boolean; // all true
    shorts: boolean;                              // false
  };
}

export interface ParsedLine {
  index: number;            // 0-based line number in the file
  raw: string;              // the line without its EOL
  section: string;          // trimmed text of the nearest heading above ('' before any)
  listItem: boolean;        // starts with a -, * or + marker
  checked: boolean | null;  // null: no checkbox
  id: string | null;        // MD-4, first video link on the line
  title: string;            // MD-5, unescaped
  onlyVideo: boolean;       // list item holding nothing but this one video (WR-4)
}
export type LineStatus = 'seen' | 'not-counted' | 'no-link';

export interface SeenIndex {
  ids: Map<string, boolean>;          // every ID in the file → counts as seen? (MD-7, DET-4)
  titles: Map<string, boolean>;       // normalized title of every linked line → counts as seen?
  overrides: Record<string, boolean>; // WR-8, by ID
}
export interface Verdict { seen: boolean; by: 'link' | 'title' | 'override' | null }

export interface Video { id: string | null; title: string }
export interface Ctx { rule: Rule; section: string }

export type Patch =
  | { op: 'replace'; at: number; from: string; to: string }
  | { op: 'delete'; at: number; line: string; eol?: string; prevEol?: string }   // eol: the line's own EOL; prevEol: the previous line's EOL when the delete clears it
  | { op: 'insert'; at: number; line: string; eol?: string; prevEol?: string };
export type EditAction =
  | { kind: 'mark' | 'unmark'; video: Video; ctx: Ctx }
  | { kind: 'patches'; patches: Patch[] };
export type EditResult = { text: string; patches: Patch[] } | { error: 'other-text' | 'conflict' };

export interface Cache { text: string; name: string; readAt: number; state: FileState; error?: string }

/** WR-10, D-24: a mark the file has not received yet. In click order, at most one per id. */
export interface PendingMark { id: string; seen: boolean; title: string }
