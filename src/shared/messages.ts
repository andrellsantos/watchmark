// Messages from pages and content scripts to the service worker. Messages with a `target` go to the offscreen document instead.
import type { Key } from '../core/i18n';
import type { Patch, PendingMark } from '../core/types';

export type UndoToken =
  | { where: 'file' | 'text'; patches: Patch[]; override?: { id: string; before: boolean | null }; pending?: { id: string; before: PendingMark | null } }  // pending: the entry the mark dropped (WR-10); undo puts it back; patches: those applied, undo inverts them (WR-7). override: the stale override the mark removed (D-17); undo sets it back to `before`, null deletes it
  | { where: 'local'; id: string; before: boolean | null; pending?: { id: string; before: PendingMark | null } }        // the override before the mark; null: there was none
  | { where: 'pending'; id: string; before: boolean | null; pendingBefore: PendingMark | null }; // WR-10: a mark kept for later. The override and the pending entry before it; null: there was none

/** `chrome.storage.session` key `counts`: what each tab's content script last reported (D-06). */
export type Counts = Record<number, { seen: number; total: number }>;

export type Msg =
  | { type: 'hello' }
  | { type: 'count'; seen: number; total: number }
  | { type: 'mark'; video: { id: string; title: string }; seen: boolean }
  | { type: 'undo'; undo: UndoToken }
  | { type: 'reread'; fresh?: true }; // fresh (FA-9): after a change of file or source a failed read must not keep the old list

/** `message` is a dictionary key ('' for a quiet undo); `vars` fill its placeholders. The page says it in its language (LG-3). */
export type MarkResult =
  | { ok: true; message: Key | ''; vars: Record<string, string>; undo: UndoToken }
  | { ok: false; message: Key; vars: Record<string, string> };
