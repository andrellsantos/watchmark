import type { EditAction } from '../core/types';
import { loadHandle } from '../shared/handle';
import { fileState } from '../shared/file-errors';
import { editFile, readFile } from './file';

// A live handle was observed to keep Chrome's session grant alive after the popup that granted it closes (spike check 5 follow-up, verified while an extension page is open).
let held: FileSystemFileHandle | null = null;

// The worker sends `{ target: 'offscreen', type, action? }`. Other messages (the page's hello, the popup's reread) also reach this document: ignore them.
chrome.runtime.onMessage.addListener((msg: { target?: string; type?: string; action?: EditAction }, _sender, reply) => {
  if (msg?.target !== 'offscreen') return;
  (async () => {
    try {
      const h = await loadHandle(); // every request, so a changed file is picked up
      held = h;
      if (!h) return { state: 'none' };
      return msg.type === 'edit' ? await editFile(h, msg.action!) : await readFile(h, 'read');
    } catch (e) {
      return { state: fileState(e) };
    }
  })().then(reply);
  return true;
});
