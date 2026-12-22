// File work in the offscreen document (FA-3). Always queryPermission first; never requestPermission (FA-4, FA-5).
import { editText } from '../core/edit';
import type { EditAction, FileState, Patch } from '../core/types';
import { fileState } from '../shared/file-errors';

type Mode = 'read' | 'readwrite';
// queryPermission is not in TypeScript's DOM lib yet.
type Handle = FileSystemFileHandle & { queryPermission(d: { mode: Mode }): Promise<PermissionState> };

export type ReadResult = { text: string; name: string } | { state: FileState; name?: string }; // name: FA-9, reading `h.name` needs no permission
export type EditResult = { text: string; name: string; patches: Patch[] } | { state: FileState } | { error: 'other-text' | 'conflict' | 'encoding' };

// File.text() drops a leading BOM; keep it so a write puts every byte back (WR-7).
// `fatal` is for the edit path: a byte that is not UTF-8 would become U+FFFD on write, so the edit throws instead (WR-11). Reading stays lossy.
async function readText(h: FileSystemFileHandle, fatal = false): Promise<string> {
  return new TextDecoder('utf-8', { ignoreBOM: true, fatal }).decode(await (await h.getFile()).arrayBuffer());
}

export async function readFile(h: FileSystemFileHandle, mode: Mode): Promise<ReadResult> {
  try {
    if ((await (h as Handle).queryPermission({ mode })) !== 'granted') return { state: 'expired', name: h.name };
    return { text: await readText(h), name: h.name };
  } catch (e) {
    return { state: fileState(e), name: h.name };
  }
}

export async function editFile(h: FileSystemFileHandle, action: EditAction): Promise<EditResult> {
  try {
    if ((await (h as Handle).queryPermission({ mode: 'readwrite' })) !== 'granted') return { state: 'expired' };
    let text: string;
    try {
      text = await readText(h, true); // fresh text, right before the write (WR-5)
    } catch (e) {
      if (e instanceof TypeError) return { error: 'encoding' }; // not UTF-8: write nothing (WR-11). Other errors are file states.
      throw e;
    }
    const r = editText(text, action);
    if ('error' in r) return r;
    if (r.patches.length) {
      const w = await h.createWritable();
      try {
        await w.write(r.text);
        await w.close();
      } catch (e) {
        await w.abort().catch(() => {}); // else a .crswap file stays next to the user's file
        throw e;
      }
    }
    return { text: r.text, name: h.name, patches: r.patches };
  } catch (e) {
    return { state: fileState(e) };
  }
}
