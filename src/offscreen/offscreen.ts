import type { EditAction } from '../core/types';
import { loadHandle } from '../shared/handle';
import { fileState } from '../shared/file-errors';
import { editFile, readFile } from './file';

// The worker sends `{ target: 'offscreen', type, action? }`. Other messages (the page's hello, the popup's reread) also reach this document: ignore them.
chrome.runtime.onMessage.addListener((msg: { target?: string; type?: string; action?: EditAction }, _sender, reply) => {
  if (msg?.target !== 'offscreen') return;
  (async () => {
    try {
      const h = await loadHandle();
      if (!h) return { state: 'none' };
      return msg.type === 'edit' ? await editFile(h, msg.action!) : await readFile(h, 'read');
    } catch (e) {
      return { state: fileState(e) };
    }
  })().then(reply);
  return true;
});
