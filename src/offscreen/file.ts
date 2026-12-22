// File work in the offscreen document (FA-3). Always queryPermission first; never requestPermission (FA-4, FA-5).
import { editText } from '../core/edit';
import type { EditAction, FileState, Patch } from '../core/types';
import { fileState } from '../shared/file-errors';

type Mode = 'read' | 'readwrite';
// queryPermission is not in TypeScript's DOM lib yet.
type Handle = FileSystemFileHandle & { queryPermission(d: { mode: Mode }): Promise<PermissionState> };

export type ReadResult = { text: string; name: string } | { state: FileState };
export type EditResult = { text: string; name: string; patches: Patch[] } | { state: FileState } | { error: 'other-text' | 'conflict' };

// File.text() drops a leading BOM; keep it so a write puts every byte back (WR-7).
async function readText(h: FileSystemFileHandle): Promise<string> {
  return new TextDecoder('utf-8', { ignoreBOM: true }).decode(await (await h.getFile()).arrayBuffer());
}

export async function readFile(h: FileSystemFileHandle, mode: Mode): Promise<ReadResult> {
  try {
    if ((await (h as Handle).queryPermission({ mode })) !== 'granted') return { state: 'expired' };
    return { text: await readText(h), name: h.name };
  } catch (e) {
    return { state: fileState(e) };
  }
}

export async function editFile(h: FileSystemFileHandle, action: EditAction): Promise<EditResult> {
  try {
    if ((await (h as Handle).queryPermission({ mode: 'readwrite' })) !== 'granted') return { state: 'expired' };
    const r = editText(await readText(h), action); // fresh text, right before the write (WR-5)
    if ('error' in r) return r;
    if (r.patches.length) {
      const w = await h.createWritable();
      await w.write(r.text);
      await w.close();
    }
    return { text: r.text, name: h.name, patches: r.patches };
  } catch (e) {
    return { state: fileState(e) };
  }
}
