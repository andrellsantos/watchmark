// Where a mark is written (WR-1 to WR-12). Callers run these through one serial() queue (WR-6, D-08).
import { editText } from '../core/edit';
import { invert } from '../core/lines';
import type { Cache, EditAction, Patch, PendingMark, Settings } from '../core/types';
import type { EditResult as FileEdit } from '../offscreen/file';
import { t, type Key } from '../core/i18n';
import type { MarkResult, UndoToken } from '../shared/messages';
import type { State } from '../shared/storage';
import { markAction, tryEdit, withEntry } from './pending';

export interface MarkDeps {
  load(): Promise<State>;
  editFile(a: EditAction): Promise<FileEdit>;
  saveSettings(p: Partial<Settings>): Promise<void>;
  saveOverrides(o: Record<string, boolean>): Promise<void>;
  saveCache(c: Cache): Promise<void>;
  savePending(p: PendingMark[]): Promise<void>;
}

const fail = (message: Key, vars: Record<string, string> = {}): MarkResult => ({ ok: false, message, vars });
const FILE_ERRORS: Record<string, Key> = { expired: 'errExpired', missing: 'errMissing', locked: 'errLocked' };

/**
 * Runs one edit on the file or the pasted text, then reports through `done` with the patches that were applied.
 * `kept` answers when the file gave a state instead (D-24); without it that is an error for the toast.
 */
async function apply(
  where: 'file' | 'text', action: EditAction, st: State, deps: MarkDeps, conflict: Key,
  done: (name: string, patches: Patch[]) => MarkResult,
  kept?: () => Promise<MarkResult>,
): Promise<MarkResult> {
  const other = (e: 'other-text' | 'conflict') => fail(e === 'other-text' ? 'toastOtherText' : conflict);
  if (where === 'text') {
    const r = editText(st.settings.text, action);
    if ('error' in r) return other(r.error);
    if (r.patches.length) await deps.saveSettings({ text: r.text });
    return done(t(st.settings.language, 'pastedTextName'), r.patches);
  }
  const r = await tryEdit(deps, action);
  if ('state' in r) {
    await deps.saveCache({ ...st.cache, state: r.state }); // the popup shows why; the old text stays (FA-4)
    if (kept) return kept();
    return fail(FILE_ERRORS[r.state] ?? 'errGeneric', { file: st.cache.name });
  }
  if ('error' in r) return r.error === 'encoding' ? fail('errEncoding', { file: st.cache.name }) : other(r.error); // WR-11: nothing was written, so no override and no pending entry
  // Every tab updates through storage.onChanged. Also when nothing changed: the text just read is the freshest, and the state is ok.
  await deps.saveCache({ text: r.text, name: r.name, readAt: Date.now(), state: 'ok' });
  return done(r.name, r.patches);
}

export async function handleMark(req: { video: { id: string; title: string }; seen: boolean }, deps: MarkDeps): Promise<MarkResult> {
  const st = await deps.load();
  const { settings, cache, overrides } = st;
  const { id } = req.video;
  if (settings.source === 'url' || (settings.source === 'file' && !settings.writeOnMark)) { // WR-8; pasted text always edits the text (WR-12)
    await deps.saveOverrides({ ...overrides, [id]: req.seen });
    const dropped = await dropPending(st, id, deps);
    return {
      ok: true, message: req.seen ? 'toastLocalMarked' : 'toastLocalUnmarked', vars: {},
      undo: { where: 'local', id, before: id in overrides ? overrides[id] : null, ...(dropped && { pending: { id, before: dropped } }) },
    };
  }
  const where = settings.source === 'text' ? 'text' : 'file'; // WR-12
  // TS-3, D-15: no check of the stored cache.state here. editFile answers with the live state, so a stale `locked` cannot block marks.
  const action = markAction(req.video, req.seen, settings);
  const r = await apply(where, action, st, deps, 'errGeneric', (name, patches) =>
    ({ ok: true, message: req.seen ? 'toastAdded' : 'toastRemoved', vars: { file: name }, undo: { where, patches } }),
    where === 'file' ? () => keep(req, st, deps) : undefined);
  if (!r.ok || r.undo.where === 'pending') return r;
  let undo = r.undo as FileToken;
  const dropped = await dropPending(st, id, deps);
  if (dropped) undo = { ...undo, pending: { id, before: dropped } };
  if (id in overrides) {
    // D-17: the file or text now decides this video, so a stale override must not hide it. Undo puts the override back.
    const { [id]: removed, ...rest } = overrides;
    await deps.saveOverrides(rest);
    undo = { ...undo, override: { id, before: removed } };
  }
  return { ...r, undo };
}

/** WR-10: a mark that decides this id (file, text or local) makes an older pending value for it stale, so a flush must not write it. Returns the entry it removed, for Undo. */
async function dropPending(st: State, id: string, deps: MarkDeps): Promise<PendingMark | undefined> {
  const entry = st.pending.find((p) => p.id === id);
  if (entry) await deps.savePending(withEntry(st.pending, id, null));
  return entry;
}

/** Undo: puts the pending entry for `p.id` back to `p.before`. Returns what was there, for the redo token. */
async function restorePending(st: State, p: { id: string; before: PendingMark | null }, deps: MarkDeps): Promise<{ id: string; before: PendingMark | null }> {
  const now = st.pending.find((x) => x.id === p.id) ?? null;
  if (now || p.before) await deps.savePending(withEntry(st.pending, p.id, p.before));
  return { id: p.id, before: now };
}

/** WR-10, D-24: the file cannot take the mark now. It shows at once as an override and waits in `pending` for access. */
async function keep(req: { video: { id: string; title: string }; seen: boolean }, st: State, deps: MarkDeps): Promise<MarkResult> {
  const { id, title } = req.video;
  const name = st.cache.name;
  await deps.saveOverrides({ ...st.overrides, [id]: req.seen });
  await deps.savePending(withEntry(st.pending, id, { id, seen: req.seen, title }));
  return {
    ok: true, message: name ? 'toastPending' : 'toastPendingNoName', vars: name ? { file: name } : {},
    undo: { where: 'pending', id, before: id in st.overrides ? st.overrides[id] : null, pendingBefore: st.pending.find((p) => p.id === id) ?? null },
  };
}

type FileToken = Extract<UndoToken, { patches: Patch[] }>;

/** WR-7: reverses only the lines this mark changed. The result's `undo` is the token that redoes it. */
export async function handleUndo(token: UndoToken, deps: MarkDeps): Promise<MarkResult> {
  const st = await deps.load();
  if (token.where === 'local') {
    const { [token.id]: now = null, ...rest } = st.overrides;
    await deps.saveOverrides(token.before === null ? rest : { ...rest, [token.id]: token.before });
    const pending = token.pending && await restorePending(st, token.pending, deps);
    return { ok: true, message: '', vars: {}, undo: { where: 'local', id: token.id, before: now, ...(pending && { pending }) } };
  }
  if (token.where === 'pending') { // WR-10: back to the override and the pending entry from before. The redo token holds what is there now.
    const { [token.id]: now = null, ...rest } = st.overrides;
    await deps.saveOverrides(token.before === null ? rest : { ...rest, [token.id]: token.before });
    await deps.savePending(withEntry(st.pending, token.id, token.pendingBefore));
    return { ok: true, message: '', vars: {}, undo: { where: 'pending', id: token.id, before: now, pendingBefore: st.pending.find((p) => p.id === token.id) ?? null } };
  }
  const action: EditAction = { kind: 'patches', patches: invert(token.patches) };
  const r = await apply(token.where, action, st, deps, 'errUndo', (_name, patches) => ({ ok: true, message: '', vars: {}, undo: { where: token.where, patches } }));
  if (!r.ok) return r;
  let undo = r.undo as FileToken;
  if (token.override) {
    const { id, before } = token.override;
    const { [id]: now = null, ...rest } = st.overrides;
    await deps.saveOverrides(before === null ? rest : { ...rest, [id]: before });
    undo = { ...undo, override: { id, before: now } };
  }
  if (token.pending) undo = { ...undo, pending: await restorePending(st, token.pending, deps) };
  return { ...r, undo };
}
