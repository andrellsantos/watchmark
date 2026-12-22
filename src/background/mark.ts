// Where a mark is written (WR-1 to WR-9). Callers run these through one serial() queue (WR-6, D-08).
import { editText } from '../core/edit';
import { invert } from '../core/lines';
import type { Cache, EditAction, Patch, Settings } from '../core/types';
import type { EditResult as FileEdit } from '../offscreen/file';
import { t } from '../shared/i18n';
import type { MarkResult, UndoToken } from '../shared/messages';
import type { State } from '../shared/storage';

export interface MarkDeps {
  load(): Promise<State>;
  editFile(a: EditAction): Promise<FileEdit>;
  saveSettings(p: Partial<Settings>): Promise<void>;
  saveOverrides(o: Record<string, boolean>): Promise<void>;
  saveCache(c: Cache): Promise<void>;
}

const fail = (message: string, subs: string[] = []): MarkResult => ({ ok: false, message, subs });
const FILE_ERRORS: Record<string, string> = { expired: 'errExpired', missing: 'errMissing', locked: 'errLocked' };

/** Runs one edit on the file or the pasted text, then reports through `done` with the patches that were applied. */
async function apply(
  where: 'file' | 'text', action: EditAction, st: State, deps: MarkDeps, conflict: string,
  done: (name: string, patches: Patch[]) => MarkResult,
): Promise<MarkResult> {
  const other = (e: 'other-text' | 'conflict') => fail(e === 'other-text' ? 'toastOtherText' : conflict);
  if (where === 'text') {
    const r = editText(st.settings.text, action);
    if ('error' in r) return other(r.error);
    if (r.patches.length) await deps.saveSettings({ text: r.text });
    return done(t('pastedTextName'), r.patches);
  }
  let r: FileEdit;
  try {
    r = await deps.editFile(action);
  } catch (e) {
    console.warn('Watchmark: writing the file failed', e);
    r = { state: 'error' };
  }
  if ('state' in r) {
    await deps.saveCache({ ...st.cache, state: r.state }); // the popup shows why; the old text stays (FA-4)
    return fail(FILE_ERRORS[r.state] ?? 'errGeneric', [st.cache.name]);
  }
  if ('error' in r) return other(r.error);
  // Every tab updates through storage.onChanged. Also when nothing changed: the text just read is the freshest, and the state is ok.
  await deps.saveCache({ text: r.text, name: r.name, readAt: Date.now(), state: 'ok' });
  return done(r.name, r.patches);
}

export async function handleMark(req: { video: { id: string; title: string }; seen: boolean }, deps: MarkDeps): Promise<MarkResult> {
  const st = await deps.load();
  const { settings, cache, overrides } = st;
  const { id } = req.video;
  if (settings.source === 'url' || !settings.writeOnMark) { // WR-8
    await deps.saveOverrides({ ...overrides, [id]: req.seen });
    return { ok: true, message: req.seen ? 'toastLocalMarked' : 'toastLocalUnmarked', subs: [], undo: { where: 'local', id, before: id in overrides ? overrides[id] : null } };
  }
  const where = settings.source === 'text' ? 'text' : 'file'; // WR-9
  // TS-3, D-15: no check of the stored cache.state here. editFile answers with the live state, so a stale `locked` cannot block marks.
  const action: EditAction = { kind: req.seen ? 'mark' : 'unmark', video: req.video, ctx: { rule: settings.rule, section: settings.section } };
  const r = await apply(where, action, st, deps, 'errGeneric', (name, patches) =>
    ({ ok: true, message: req.seen ? 'toastAdded' : 'toastRemoved', subs: [name], undo: { where, patches } }));
  if (!r.ok || !(id in overrides)) return r;
  // D-17: the file or text now decides this video, so a stale override must not hide it. Undo puts the override back.
  const { [id]: removed, ...rest } = overrides;
  await deps.saveOverrides(rest);
  return { ...r, undo: { ...r.undo as FileToken, override: { id, before: removed } } };
}

type FileToken = Extract<UndoToken, { patches: Patch[] }>;

/** WR-7: reverses only the lines this mark changed. The result's `undo` is the token that redoes it. */
export async function handleUndo(token: UndoToken, deps: MarkDeps): Promise<MarkResult> {
  const st = await deps.load();
  if (token.where === 'local') {
    const { [token.id]: now = null, ...rest } = st.overrides;
    await deps.saveOverrides(token.before === null ? rest : { ...rest, [token.id]: token.before });
    return { ok: true, message: '', subs: [], undo: { where: 'local', id: token.id, before: now } };
  }
  const action: EditAction = { kind: 'patches', patches: invert(token.patches) };
  const r = await apply(token.where, action, st, deps, 'errUndo', (_name, patches) => ({ ok: true, message: '', subs: [], undo: { where: token.where, patches } }));
  if (!r.ok || !token.override) return r;
  const { id, before } = token.override;
  const { [id]: now = null, ...rest } = st.overrides;
  await deps.saveOverrides(before === null ? rest : { ...rest, [id]: before });
  return { ...r, undo: { ...r.undo as FileToken, override: { id, before: now } } };
}
