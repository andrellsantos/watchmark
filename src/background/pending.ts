// Pending marks (WR-10, D-24): marks the file could not take yet, written when access returns. Runs inside the worker's serial() queue (WR-6).
import type { Cache, EditAction, FileState, PendingMark, Settings } from '../core/types';
import type { EditResult as FileEdit } from '../offscreen/file';
import type { MarkDeps } from './mark';

export const markAction = (v: { id: string; title: string }, seen: boolean, s: Settings): EditAction =>
  ({ kind: seen ? 'mark' : 'unmark', video: v, ctx: { rule: s.rule, section: s.section } });

/** The list with `entry` as the only one for `id`, at the end; null removes it. At most one entry per id. */
export const withEntry = (list: PendingMark[], id: string, entry: PendingMark | null): PendingMark[] =>
  entry ? [...list.filter((p) => p.id !== id), entry] : list.filter((p) => p.id !== id);

/** One edit through the offscreen document. A throw counts as an `error` state, like a failed write. */
export async function tryEdit(deps: MarkDeps, action: EditAction): Promise<FileEdit> {
  try {
    return await deps.editFile(action);
  } catch (e) {
    console.warn('Watchmark: writing the file failed', e);
    return { state: 'error' };
  }
}

/**
 * Writes the pending marks to the current file, in order. Call it after a reread that gave `ok`.
 * An entry is removed when written, or when its line has other text (its override stays). On a `conflict`, an `encoding` error or a file state the flush
 * stops and the entry and the rest stay, in place. The cache, the overrides and the pending list are each saved once, at the end (WR-10).
 */
export async function flushPending(deps: MarkDeps): Promise<void> {
  const { settings, cache, overrides, pending } = await deps.load();
  if (settings.source !== 'file' || !settings.writeOnMark || !pending.length) return; // writing off: they wait (WR-8, WR-10)
  let left = pending;
  let rest = overrides;
  let last: { text: string; name: string } | null = null;
  let stop: FileState | null = null;
  for (const p of pending) {
    const r = await tryEdit(deps, markAction({ id: p.id, title: p.title }, p.seen, settings));
    if ('state' in r) { stop = r.state; break; }
    if ('error' in r && (r.error === 'conflict' || r.error === 'encoding')) break; // WR-11: a file that is not UTF-8 takes nothing
    left = left.filter((x) => x !== p);
    if ('error' in r) continue; // other-text: the line stays as it is, the local mark stays too
    last = r;
    const { [p.id]: _written, ...others } = rest; // D-17: the file decides this video now
    rest = others;
  }
  if (last || stop) {
    const next: Cache = last ? { text: last.text, name: last.name, readAt: Date.now(), state: 'ok' } : { ...cache };
    await deps.saveCache(stop ? { ...next, state: stop } : next);
  }
  if (rest !== overrides) await deps.saveOverrides(rest);
  if (left.length !== pending.length) await deps.savePending(left);
}
